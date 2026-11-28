package com.ks1.exam.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.ks1.exam.common.BizException;
import com.ks1.exam.domain.entity.Entities;
import com.ks1.exam.domain.mapper.ExamAnswerMapper;
import com.ks1.exam.domain.mapper.ExamMapper;
import com.ks1.exam.domain.mapper.ExamRecordMapper;
import com.ks1.exam.domain.mapper.PaperMapper;
import com.ks1.exam.domain.mapper.PaperQuestionMapper;
import com.ks1.exam.domain.mapper.QuestionMapper;
import com.ks1.exam.domain.mapper.UserMapper;
import com.ks1.exam.domain.mapper.WrongBookMapper;
import com.ks1.exam.dto.ExamDtos;
import com.ks1.exam.dto.QuestionDtos;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.TreeSet;
import java.util.stream.Collectors;

/**
 * 考试：开考、作答、交卷判分、成绩查询
 */
@Service
@RequiredArgsConstructor
public class ExamService {

    private static final String LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

    private final ExamMapper examMapper;
    private final ExamRecordMapper recordMapper;
    private final ExamAnswerMapper answerMapper;
    private final PaperMapper paperMapper;
    private final PaperQuestionMapper paperQuestionMapper;
    private final QuestionMapper questionMapper;
    private final WrongBookMapper wrongBookMapper;
    private final UserMapper userMapper;
    private final QuestionService questionService;
    private final DailyPracticeService dailyPracticeService;
    private final OperationLogService operationLogService;

    public List<ExamDtos.ExamRow> listForAdmin(String keyword) {
        LambdaQueryWrapper<Entities.Exam> wrapper = new LambdaQueryWrapper<>();
        if (StringUtils.hasText(keyword)) {
            wrapper.like(Entities.Exam::getTitle, keyword.trim());
        }
        wrapper.orderByDesc(Entities.Exam::getId);
        return examMapper.selectList(wrapper).stream().map(this::toRow).toList();
    }

    /** 学员可见的考试：已发布且未结束 */
    public List<ExamDtos.ExamRow> listForStudent(Long userId) {
        LocalDateTime now = LocalDateTime.now();
        List<Entities.Exam> exams = examMapper.selectList(new LambdaQueryWrapper<Entities.Exam>()
                .eq(Entities.Exam::getPublished, 1)
                .ge(Entities.Exam::getEndAt, now)
                .orderByAsc(Entities.Exam::getStartAt));
        return exams.stream().map(this::toRow).toList();
    }

    public Long create(ExamDtos.SaveExamRequest request) {
        validateTime(request);
        Entities.Exam exam = new Entities.Exam();
        fill(exam, request);
        examMapper.insert(exam);
        return exam.getId();
    }

    public void update(Long id, ExamDtos.SaveExamRequest request) {
        validateTime(request);
        Entities.Exam exists = examMapper.selectById(id);
        if (exists == null) {
            throw new BizException("考试不存在");
        }
        Entities.Exam exam = new Entities.Exam();
        exam.setId(id);
        fill(exam, request);
        examMapper.updateById(exam);
    }

    public void publish(Long id, Integer published) {
        Entities.Exam exists = examMapper.selectById(id);
        if (exists == null) {
            throw new BizException("考试不存在");
        }
        Entities.Exam exam = new Entities.Exam();
        exam.setId(id);
        exam.setPublished(published == null ? 1 : published);
        examMapper.updateById(exam);
    }

    @Transactional
    public void delete(Long id) {
        Long records = recordMapper.selectCount(new LambdaQueryWrapper<Entities.ExamRecord>()
                .eq(Entities.ExamRecord::getExamId, id));
        if (records != null && records > 0) {
            throw new BizException("已有考生作答记录，不能删除该考试");
        }
        examMapper.deleteById(id);
    }

    /**
     * 开始或继续一次作答
     */
    @Transactional
    public ExamDtos.StartResult start(Long examId, Long userId) {
        Entities.Exam exam = examMapper.selectById(examId);
        if (exam == null) {
            throw new BizException("考试不存在");
        }
        if (exam.getPublished() == null || exam.getPublished() != 1) {
            throw new BizException("考试尚未发布");
        }
        LocalDateTime now = LocalDateTime.now();
        if (exam.getStartAt() != null && now.isBefore(exam.getStartAt())) {
            throw new BizException("考试尚未开始");
        }
        if (exam.getEndAt() != null && now.isAfter(exam.getEndAt())) {
            throw new BizException("考试已结束");
        }
        // 非节假日强制参与：今日必练未完成时，先完成每日练习
        if (exam.getDailyFlag() == null || exam.getDailyFlag() != 1) {
            dailyPracticeService.assertTodayCompleted(userId);
        }

        Entities.ExamRecord record = recordMapper.selectOne(new LambdaQueryWrapper<Entities.ExamRecord>()
                .eq(Entities.ExamRecord::getExamId, examId)
                .eq(Entities.ExamRecord::getUserId, userId)
                .eq(Entities.ExamRecord::getStatus, 0)
                .orderByDesc(Entities.ExamRecord::getId)
                .last("limit 1"));

        List<Entities.PaperQuestion> items = paperItems(exam.getPaperId());
        if (items.isEmpty()) {
            throw new BizException("该考试的试卷还没有题目，请联系管理员");
        }

        if (record == null) {
            Long attempts = recordMapper.selectCount(new LambdaQueryWrapper<Entities.ExamRecord>()
                    .eq(Entities.ExamRecord::getExamId, examId)
                    .eq(Entities.ExamRecord::getUserId, userId));
            int max = exam.getMaxAttempts() == null ? 1 : exam.getMaxAttempts();
            if (attempts != null && attempts >= max) {
                throw new BizException("已达到允许的作答次数");
            }
            record = new Entities.ExamRecord();
            record.setExamId(examId);
            record.setPaperId(exam.getPaperId());
            record.setUserId(userId);
            record.setAttemptNo((attempts == null ? 0 : attempts.intValue()) + 1);
            record.setStatus(0);
            record.setScore(0);
            record.setCorrectCount(0);
            record.setTotalCount(items.size());
            record.setStartedAt(now);
            record.setCostSeconds(0);
            recordMapper.insert(record);
        }

        int duration = exam.getDurationMinutes() == null ? 60 : exam.getDurationMinutes();
        int remain = duration * 60 - (int) Duration.between(record.getStartedAt(), now).getSeconds();
        if (exam.getEndAt() != null) {
            int untilEnd = (int) Duration.between(now, exam.getEndAt()).getSeconds();
            remain = Math.min(remain, untilEnd);
        }
        if (remain < 0) {
            remain = 0;
        }

        List<Long> questionIds = items.stream().map(Entities.PaperQuestion::getQuestionId).toList();
        Map<Long, Entities.Question> questions = new HashMap<>();
        questionMapper.selectBatchIds(questionIds).forEach(q -> questions.put(q.getId(), q));
        Map<Long, List<QuestionDtos.OptionView>> options = questionService.optionsOf(questionIds);

        List<ExamDtos.ExamPaperItem> examItems = new ArrayList<>();
        for (Entities.PaperQuestion item : items) {
            Entities.Question q = questions.get(item.getQuestionId());
            if (q == null) {
                continue;
            }
            examItems.add(new ExamDtos.ExamPaperItem(q.getId(), q.getQuType(), q.getContent(), item.getScore(),
                    hideRight(options.getOrDefault(q.getId(), List.of()))));
        }
        int totalScore = items.stream().mapToInt(i -> i.getScore() == null ? 0 : i.getScore()).sum();
        return new ExamDtos.StartResult(record.getId(), exam.getId(), exam.getTitle(), duration,
                examItems.size(), totalScore, remain, examItems, savedAnswers(record.getId()),
                exam.getDailyFlag());
    }

    /** 判断一次作答是否属于每日练习（用于交卷后立即返回标准答案与解析） */
    public boolean isDailyRecord(Long recordId) {
        Entities.ExamRecord record = recordMapper.selectById(recordId);
        if (record == null) {
            return false;
        }
        Entities.Exam exam = examMapper.selectById(record.getExamId());
        return exam != null && exam.getDailyFlag() != null && exam.getDailyFlag() == 1;
    }

    /**
     * 交卷并自动判分
     */
    @Transactional
    public ExamDtos.RecordRow submit(Long recordId, Long userId, ExamDtos.SubmitRequest request) {
        Entities.ExamRecord record = recordMapper.selectById(recordId);
        if (record == null || !Objects.equals(record.getUserId(), userId)) {
            throw new BizException("考试记录不存在");
        }
        if (record.getStatus() != null && record.getStatus() == 1) {
            throw new BizException("本次作答已交卷");
        }
        Entities.Exam exam = examMapper.selectById(record.getExamId());
        if (exam == null) {
            throw new BizException("考试不存在");
        }
        List<Entities.PaperQuestion> items = paperItems(record.getPaperId());
        List<Long> questionIds = items.stream().map(Entities.PaperQuestion::getQuestionId).toList();
        Map<Long, List<QuestionDtos.OptionView>> options = questionService.optionsOf(questionIds);
        Map<Long, String> submitted = new HashMap<>();
        if (request != null && request.getAnswers() != null) {
            for (ExamDtos.AnswerItem item : request.getAnswers()) {
                if (item.getQuestionId() != null) {
                    submitted.put(item.getQuestionId(), item.getAnswerText());
                }
            }
        }

        answerMapper.delete(new LambdaQueryWrapper<Entities.ExamAnswer>()
                .eq(Entities.ExamAnswer::getRecordId, recordId));

        int totalScore = 0;
        int gotScore = 0;
        int correctCount = 0;
        for (Entities.PaperQuestion item : items) {
            int full = item.getScore() == null ? 0 : item.getScore();
            totalScore += full;
            List<QuestionDtos.OptionView> opts = options.getOrDefault(item.getQuestionId(), List.of());
            String right = rightAnswerKey(opts);
            String mine = normalize(submitted.get(item.getQuestionId()));
            boolean rightFlag = !mine.isEmpty() && mine.equals(right);
            if (rightFlag) {
                gotScore += full;
                correctCount++;
            } else {
                markWrong(userId, item.getQuestionId());
            }
            Entities.ExamAnswer answer = new Entities.ExamAnswer();
            answer.setRecordId(recordId);
            answer.setQuestionId(item.getQuestionId());
            answer.setAnswerText(mine);
            answer.setIsCorrect(rightFlag ? 1 : 0);
            answer.setScore(rightFlag ? full : 0);
            answerMapper.insert(answer);
        }

        LocalDateTime now = LocalDateTime.now();
        int cost = (int) Math.max(0, Duration.between(record.getStartedAt(), now).getSeconds());
        int switchCount = request == null || request.getSwitchCount() == null
                ? 0 : Math.max(0, request.getSwitchCount());
        Entities.ExamRecord update = new Entities.ExamRecord();
        update.setId(recordId);
        update.setStatus(1);
        update.setScore(gotScore);
        update.setCorrectCount(correctCount);
        update.setTotalCount(items.size());
        update.setSubmittedAt(now);
        update.setCostSeconds(cost);
        update.setSwitchCount(switchCount);
        recordMapper.updateById(update);

        record.setStatus(1);
        record.setScore(gotScore);
        record.setCorrectCount(correctCount);
        record.setTotalCount(items.size());
        record.setSubmittedAt(now);
        record.setCostSeconds(cost);
        record.setSwitchCount(switchCount);
        operationLogService.record("提交答卷", "考试：" + exam.getTitle() + "，得分：" + gotScore
                + "/" + totalScore + "，切屏：" + switchCount + " 次");
        return toRow(record, exam, totalScore);
    }

    public List<ExamDtos.RecordRow> myRecords(Long userId) {
        List<Entities.ExamRecord> records = recordMapper.selectList(new LambdaQueryWrapper<Entities.ExamRecord>()
                .eq(Entities.ExamRecord::getUserId, userId)
                .orderByDesc(Entities.ExamRecord::getId));
        return records.stream().map(r -> toRow(r, examMapper.selectById(r.getExamId()), null)).toList();
    }

    public List<ExamDtos.RecordRow> recordsOfExam(Long examId) {
        Entities.Exam exam = examMapper.selectById(examId);
        List<Entities.ExamRecord> records = recordMapper.selectList(new LambdaQueryWrapper<Entities.ExamRecord>()
                .eq(Entities.ExamRecord::getExamId, examId)
                .orderByDesc(Entities.ExamRecord::getId));
        return records.stream().map(r -> toRow(r, exam, null)).toList();
    }

    /**
     * 成绩详情：含作答、正确答案（字母形式）与解析
     */
    public ExamDtos.RecordDetail recordDetail(Long recordId, Long userId, boolean admin) {
        Entities.ExamRecord record = recordMapper.selectById(recordId);
        if (record == null) {
            throw new BizException("考试记录不存在");
        }
        if (!admin && !Objects.equals(record.getUserId(), userId)) {
            throw new BizException(403, "无权查看该成绩");
        }
        Entities.Exam exam = examMapper.selectById(record.getExamId());
        List<Entities.PaperQuestion> items = paperItems(record.getPaperId());
        List<Long> questionIds = items.stream().map(Entities.PaperQuestion::getQuestionId).toList();
        Map<Long, Entities.Question> questions = new HashMap<>();
        if (!questionIds.isEmpty()) {
            questionMapper.selectBatchIds(questionIds).forEach(q -> questions.put(q.getId(), q));
        }
        Map<Long, List<QuestionDtos.OptionView>> options = questionService.optionsOf(questionIds);
        Map<Long, Entities.ExamAnswer> answers = new HashMap<>();
        answerMapper.selectList(new LambdaQueryWrapper<Entities.ExamAnswer>()
                        .eq(Entities.ExamAnswer::getRecordId, recordId))
                .forEach(a -> answers.put(a.getQuestionId(), a));

        List<ExamDtos.AnswerDetail> details = new ArrayList<>();
        int totalScore = 0;
        for (Entities.PaperQuestion item : items) {
            Entities.Question q = questions.get(item.getQuestionId());
            if (q == null) {
                continue;
            }
            int full = item.getScore() == null ? 0 : item.getScore();
            totalScore += full;
            List<QuestionDtos.OptionView> opts = options.getOrDefault(q.getId(), List.of());
            Entities.ExamAnswer answer = answers.get(q.getId());
            String mine = answer == null ? "" : letters(answer.getAnswerText(), opts);
            String right = letters(rightAnswerKey(opts), opts);
            details.add(new ExamDtos.AnswerDetail(q.getId(), q.getQuType(), q.getContent(), mine, right,
                    answer == null ? 0 : answer.getIsCorrect(), answer == null ? 0 : answer.getScore(),
                    full, q.getAnalysis(), opts));
        }
        return new ExamDtos.RecordDetail(toRow(record, exam, totalScore), details);
    }

    // ---------------- 内部方法 ----------------

    private List<Entities.PaperQuestion> paperItems(Long paperId) {
        return paperQuestionMapper.selectList(new LambdaQueryWrapper<Entities.PaperQuestion>()
                .eq(Entities.PaperQuestion::getPaperId, paperId)
                .orderByAsc(Entities.PaperQuestion::getSortNo)
                .orderByAsc(Entities.PaperQuestion::getId));
    }

    private List<ExamDtos.AnswerItem> savedAnswers(Long recordId) {
        return answerMapper.selectList(new LambdaQueryWrapper<Entities.ExamAnswer>()
                        .eq(Entities.ExamAnswer::getRecordId, recordId))
                .stream()
                .map(a -> {
                    ExamDtos.AnswerItem item = new ExamDtos.AnswerItem();
                    item.setQuestionId(a.getQuestionId());
                    item.setAnswerText(a.getAnswerText());
                    return item;
                })
                .toList();
    }

    private void markWrong(Long userId, Long questionId) {
        Entities.WrongBook book = wrongBookMapper.selectOne(new LambdaQueryWrapper<Entities.WrongBook>()
                .eq(Entities.WrongBook::getUserId, userId)
                .eq(Entities.WrongBook::getQuestionId, questionId)
                .last("limit 1"));
        if (book == null) {
            book = new Entities.WrongBook();
            book.setUserId(userId);
            book.setQuestionId(questionId);
            book.setWrongTimes(1);
            book.setLastWrongAt(LocalDateTime.now());
            wrongBookMapper.insert(book);
        } else {
            book.setWrongTimes((book.getWrongTimes() == null ? 0 : book.getWrongTimes()) + 1);
            book.setLastWrongAt(LocalDateTime.now());
            wrongBookMapper.updateById(book);
        }
    }

    /** 去掉正确答案标记，供考生答题时使用 */
    private List<QuestionDtos.OptionView> hideRight(List<QuestionDtos.OptionView> options) {
        return options.stream()
                .map(o -> new QuestionDtos.OptionView(o.id(), o.optionText(), null, o.sortNo()))
                .toList();
    }

    private String rightAnswerKey(List<QuestionDtos.OptionView> options) {
        return options.stream()
                .filter(o -> o.isRight() != null && o.isRight() == 1)
                .map(o -> Long.valueOf(o.id()))
                .sorted()
                .map(String::valueOf)
                .collect(Collectors.joining(","));
    }

    private String normalize(String answer) {
        if (!StringUtils.hasText(answer)) {
            return "";
        }
        TreeSet<Long> ids = new TreeSet<>();
        for (String part : answer.split(",")) {
            String trimmed = part.trim();
            if (trimmed.isEmpty()) {
                continue;
            }
            try {
                ids.add(Long.valueOf(trimmed));
            } catch (NumberFormatException ignored) {
                // 忽略非法内容
            }
        }
        return ids.stream().map(String::valueOf).collect(Collectors.joining(","));
    }

    /** 选项 id 转 A/B/C/D */
    private String letters(String answerKey, List<QuestionDtos.OptionView> options) {
        if (!StringUtils.hasText(answerKey)) {
            return "";
        }
        List<String> result = new ArrayList<>();
        for (String part : answerKey.split(",")) {
            String trimmed = part.trim();
            if (trimmed.isEmpty()) {
                continue;
            }
            for (int i = 0; i < options.size(); i++) {
                if (String.valueOf(options.get(i).id()).equals(trimmed)) {
                    result.add(String.valueOf(LETTERS.charAt(i)));
                    break;
                }
            }
        }
        return String.join(",", result);
    }

    private void validateTime(ExamDtos.SaveExamRequest request) {
        if (request.getStartAt() != null && request.getEndAt() != null
                && !request.getEndAt().isAfter(request.getStartAt())) {
            throw new BizException("结束时间必须晚于开始时间");
        }
    }

    private void fill(Entities.Exam exam, ExamDtos.SaveExamRequest request) {
        exam.setPaperId(request.getPaperId());
        exam.setTitle(request.getTitle());
        exam.setStartAt(request.getStartAt());
        exam.setEndAt(request.getEndAt());
        exam.setDurationMinutes(request.getDurationMinutes() == null ? 60 : request.getDurationMinutes());
        exam.setPassScore(request.getPassScore() == null ? 60 : request.getPassScore());
        exam.setMaxAttempts(request.getMaxAttempts() == null ? 1 : request.getMaxAttempts());
        exam.setPublished(request.getPublished() == null ? 0 : request.getPublished());
    }

    private ExamDtos.ExamRow toRow(Entities.Exam exam) {
        if (exam == null) {
            return null;
        }
        Entities.Paper paper = paperMapper.selectById(exam.getPaperId());
        return new ExamDtos.ExamRow(exam.getId(), exam.getPaperId(),
                paper == null ? null : paper.getTitle(), exam.getTitle(), exam.getStartAt(), exam.getEndAt(),
                exam.getDurationMinutes(), exam.getPassScore(), exam.getMaxAttempts(), exam.getPublished(),
                paper == null ? null : paper.getQuestionCount(), paper == null ? null : paper.getTotalScore(),
                exam.getDailyFlag(), exam.getWeeklyFlag());
    }

    private ExamDtos.RecordRow toRow(Entities.ExamRecord record, Entities.Exam exam, Integer totalScore) {
        String userName = null;
        Entities.User user = userMapper.selectById(record.getUserId());
        if (user != null) {
            userName = user.getRealName();
        }
        int paperTotal = totalScore == null
                ? (exam == null ? 0 : paperQuestionMapper.selectList(new LambdaQueryWrapper<Entities.PaperQuestion>()
                        .eq(Entities.PaperQuestion::getPaperId, exam.getPaperId()))
                .stream().mapToInt(i -> i.getScore() == null ? 0 : i.getScore()).sum())
                : totalScore;
        return new ExamDtos.RecordRow(record.getId(), record.getExamId(),
                exam == null ? null : exam.getTitle(), record.getUserId(), userName, record.getAttemptNo(),
                record.getStatus(), record.getScore(), paperTotal, record.getCorrectCount(), record.getTotalCount(),
                exam == null ? null : exam.getPassScore(), record.getStartedAt(), record.getSubmittedAt(),
                record.getCostSeconds(), record.getSwitchCount());
    }
}
