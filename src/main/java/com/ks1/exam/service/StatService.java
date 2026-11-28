package com.ks1.exam.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.ks1.exam.common.BizException;
import com.ks1.exam.domain.entity.Entities;
import com.ks1.exam.domain.mapper.ExamAnswerMapper;
import com.ks1.exam.domain.mapper.ExamMapper;
import com.ks1.exam.domain.mapper.ExamRecordMapper;
import com.ks1.exam.domain.mapper.PaperMapper;
import com.ks1.exam.domain.mapper.QuestionMapper;
import com.ks1.exam.domain.mapper.UserMapper;
import com.ks1.exam.domain.mapper.WrongBookMapper;
import com.ks1.exam.dto.ExamDtos;
import com.ks1.exam.dto.QuestionDtos;
import com.ks1.exam.dto.StatDtos;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.TreeSet;
import java.util.stream.Collectors;

/**
 * 错题本与学习统计
 */
@Service
@RequiredArgsConstructor
public class StatService {

    private static final String LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

    private final WrongBookMapper wrongBookMapper;
    private final ExamRecordMapper recordMapper;
    private final ExamAnswerMapper answerMapper;
    private final ExamMapper examMapper;
    private final QuestionMapper questionMapper;
    private final PaperMapper paperMapper;
    private final UserMapper userMapper;
    private final QuestionService questionService;

    public List<StatDtos.WrongBookRow> wrongBook(Long userId) {
        List<Entities.WrongBook> books = wrongBookMapper.selectList(new LambdaQueryWrapper<Entities.WrongBook>()
                .eq(Entities.WrongBook::getUserId, userId)
                .orderByDesc(Entities.WrongBook::getLastWrongAt));
        if (books.isEmpty()) {
            return List.of();
        }
        List<Long> questionIds = books.stream().map(Entities.WrongBook::getQuestionId).toList();
        Map<Long, Entities.Question> questions = new HashMap<>();
        questionMapper.selectBatchIds(questionIds).forEach(q -> questions.put(q.getId(), q));
        Map<Long, List<QuestionDtos.OptionView>> options = questionService.optionsOf(questionIds);
        Map<Long, String> categoryNames = questionService.categoryNames();

        List<StatDtos.WrongBookRow> rows = new ArrayList<>();
        for (Entities.WrongBook book : books) {
            Entities.Question q = questions.get(book.getQuestionId());
            if (q == null) {
                continue;
            }
            rows.add(new StatDtos.WrongBookRow(book.getId(), q.getId(), q.getContent(), q.getQuType(),
                    categoryNames.get(q.getCategoryId()), book.getWrongTimes(), book.getLastWrongAt(),
                    q.getAnalysis(), options.getOrDefault(q.getId(), List.of())));
        }
        return rows;
    }

    public void removeWrong(Long userId, Long id) {
        Entities.WrongBook book = wrongBookMapper.selectById(id);
        if (book == null || !Objects.equals(book.getUserId(), userId)) {
            throw new BizException("错题记录不存在");
        }
        wrongBookMapper.deleteById(id);
    }

    /**
     * 错题重练：从个人错题库中随机抽取题目，不返回正确答案，可反复练习。
     */
    public List<StatDtos.WrongPracticeQuestion> wrongPractice(Long userId, Integer count) {
        List<Entities.WrongBook> books = wrongBookMapper.selectList(new LambdaQueryWrapper<Entities.WrongBook>()
                .eq(Entities.WrongBook::getUserId, userId)
                .orderByDesc(Entities.WrongBook::getLastWrongAt));
        if (books.isEmpty()) {
            return List.of();
        }
        Collections.shuffle(books);
        int size = Math.min(count == null || count < 1 ? 20 : count, books.size());
        List<Entities.WrongBook> picked = books.subList(0, size);
        List<Long> questionIds = picked.stream().map(Entities.WrongBook::getQuestionId).toList();
        Map<Long, Entities.Question> questions = new HashMap<>();
        questionMapper.selectBatchIds(questionIds).forEach(q -> questions.put(q.getId(), q));
        Map<Long, List<QuestionDtos.OptionView>> options = questionService.optionsOf(questionIds);
        Map<Long, String> categoryNames = questionService.categoryNames();

        List<StatDtos.WrongPracticeQuestion> rows = new ArrayList<>();
        for (Long id : questionIds) {
            Entities.Question q = questions.get(id);
            if (q == null) {
                continue;
            }
            rows.add(new StatDtos.WrongPracticeQuestion(q.getId(), q.getQuType(), q.getContent(),
                    categoryNames.get(q.getCategoryId()), hideRight(options.getOrDefault(q.getId(), List.of()))));
        }
        return rows;
    }

    /**
     * 错题重练判分：答对自动移出错题库，答错累计错题次数，并立即返回标准答案与解析。
     */
    public StatDtos.WrongCheckResult checkWrongPractice(Long userId, ExamDtos.SubmitRequest request) {
        if (request == null || request.getAnswers() == null || request.getAnswers().isEmpty()) {
            throw new BizException("请先作答后再提交");
        }
        List<Entities.WrongBook> books = wrongBookMapper.selectList(new LambdaQueryWrapper<Entities.WrongBook>()
                .eq(Entities.WrongBook::getUserId, userId));
        Map<Long, Entities.WrongBook> bookMap = books.stream()
                .collect(Collectors.toMap(Entities.WrongBook::getQuestionId, b -> b, (a, b) -> a));
        List<Long> submittedIds = request.getAnswers().stream()
                .map(ExamDtos.AnswerItem::getQuestionId)
                .filter(Objects::nonNull)
                .distinct()
                .toList();
        List<Long> questionIds = submittedIds.stream().filter(bookMap::containsKey).toList();
        if (questionIds.isEmpty()) {
            throw new BizException("本次作答题目均不在错题本中");
        }
        Map<Long, String> submitted = new HashMap<>();
        for (ExamDtos.AnswerItem item : request.getAnswers()) {
            if (item.getQuestionId() != null) {
                submitted.put(item.getQuestionId(), item.getAnswerText());
            }
        }
        Map<Long, Entities.Question> questions = new HashMap<>();
        questionMapper.selectBatchIds(questionIds).forEach(q -> questions.put(q.getId(), q));
        Map<Long, List<QuestionDtos.OptionView>> options = questionService.optionsOf(questionIds);

        int correct = 0;
        List<StatDtos.WrongCheckItem> items = new ArrayList<>();
        for (Long questionId : questionIds) {
            Entities.Question q = questions.get(questionId);
            if (q == null) {
                continue;
            }
            List<QuestionDtos.OptionView> opts = options.getOrDefault(questionId, List.of());
            String rightKey = rightAnswerKey(opts);
            String mine = normalize(submitted.get(questionId));
            boolean rightFlag = !mine.isEmpty() && mine.equals(rightKey);
            if (rightFlag) {
                correct++;
                wrongBookMapper.deleteById(bookMap.get(questionId).getId());
            } else {
                markWrong(userId, questionId);
            }
            items.add(new StatDtos.WrongCheckItem(questionId, q.getQuType(), q.getContent(),
                    letters(mine, opts), letters(rightKey, opts), rightFlag ? 1 : 0, q.getAnalysis(), opts));
        }
        Long remain = wrongBookMapper.selectCount(new LambdaQueryWrapper<Entities.WrongBook>()
                .eq(Entities.WrongBook::getUserId, userId));
        return new StatDtos.WrongCheckResult(items.size(), correct, items.size() - correct,
                remain == null ? 0 : remain.intValue(), items);
    }

    public StatDtos.StudentStat studentStat(Long userId) {
        List<Entities.ExamRecord> records = recordMapper.selectList(new LambdaQueryWrapper<Entities.ExamRecord>()
                .eq(Entities.ExamRecord::getUserId, userId));
        long examCount = records.stream().map(Entities.ExamRecord::getExamId).distinct().count();
        List<Entities.ExamRecord> submitted = records.stream()
                .filter(r -> r.getStatus() != null && r.getStatus() == 1).toList();
        int avg = submitted.isEmpty() ? 0
                : (int) Math.round(submitted.stream().mapToInt(r -> r.getScore() == null ? 0 : r.getScore())
                .average().orElse(0));
        int best = submitted.stream().mapToInt(r -> r.getScore() == null ? 0 : r.getScore()).max().orElse(0);
        long passCount = submitted.stream().filter(r -> {
            Entities.Exam exam = examMapper.selectById(r.getExamId());
            int pass = exam == null || exam.getPassScore() == null ? 60 : exam.getPassScore();
            return (r.getScore() == null ? 0 : r.getScore()) >= pass;
        }).count();
        Long wrongCount = wrongBookMapper.selectCount(new LambdaQueryWrapper<Entities.WrongBook>()
                .eq(Entities.WrongBook::getUserId, userId));
        return new StatDtos.StudentStat(examCount, submitted.size(), avg, best, passCount,
                wrongCount == null ? 0 : wrongCount);
    }

    /** 个人学习看板：最近 7 天答题量与正确率、薄弱题库 */
    public StatDtos.StudentTrend studentTrend(Long userId) {
        List<Entities.ExamRecord> records = recordMapper.selectList(new LambdaQueryWrapper<Entities.ExamRecord>()
                .eq(Entities.ExamRecord::getUserId, userId)
                .eq(Entities.ExamRecord::getStatus, 1));
        if (records.isEmpty()) {
            return new StatDtos.StudentTrend(List.of(), List.of());
        }
        Map<Long, Entities.ExamRecord> recordMap = records.stream()
                .collect(Collectors.toMap(Entities.ExamRecord::getId, r -> r, (a, b) -> a));
        List<Entities.ExamAnswer> answers = answerMapper.selectList(new LambdaQueryWrapper<Entities.ExamAnswer>()
                .in(Entities.ExamAnswer::getRecordId, recordMap.keySet()));

        java.time.LocalDate today = java.time.LocalDate.now();
        Map<java.time.LocalDate, int[]> days = new java.util.LinkedHashMap<>();
        for (int i = 6; i >= 0; i--) {
            days.put(today.minusDays(i), new int[2]);
        }
        Map<Long, Entities.Question> questions = new HashMap<>();
        List<Long> questionIds = answers.stream().map(Entities.ExamAnswer::getQuestionId)
                .filter(Objects::nonNull).distinct().toList();
        if (!questionIds.isEmpty()) {
            questionMapper.selectBatchIds(questionIds).forEach(q -> questions.put(q.getId(), q));
        }
        Map<Long, String> categoryNames = questionService.categoryNames();
        Map<Long, int[]> weak = new HashMap<>();

        for (Entities.ExamAnswer answer : answers) {
            Entities.ExamRecord record = recordMap.get(answer.getRecordId());
            if (record != null && record.getSubmittedAt() != null) {
                int[] counter = days.get(record.getSubmittedAt().toLocalDate());
                if (counter != null) {
                    counter[0]++;
                    if (answer.getIsCorrect() != null && answer.getIsCorrect() == 1) {
                        counter[1]++;
                    }
                }
            }
            Entities.Question question = questions.get(answer.getQuestionId());
            if (question != null && question.getCategoryId() != null) {
                int[] counter = weak.computeIfAbsent(question.getCategoryId(), k -> new int[2]);
                counter[0]++;
                if (answer.getIsCorrect() == null || answer.getIsCorrect() == 0) {
                    counter[1]++;
                }
            }
        }

        List<StatDtos.DailyTrendRow> trend = days.entrySet().stream()
                .map(e -> new StatDtos.DailyTrendRow(e.getKey().toString(), e.getValue()[0], e.getValue()[1]))
                .toList();
        List<StatDtos.WeakCategoryRow> weakRows = weak.entrySet().stream()
                .filter(e -> e.getValue()[1] > 0)
                .sorted((a, b) -> Integer.compare(b.getValue()[1], a.getValue()[1]))
                .limit(3)
                .map(e -> new StatDtos.WeakCategoryRow(e.getKey(), categoryNames.get(e.getKey()),
                        e.getValue()[0], e.getValue()[1]))
                .toList();
        return new StatDtos.StudentTrend(trend, weakRows);
    }

    public StatDtos.AdminStat adminStat() {
        Long users = userMapper.selectCount(null);
        Long questions = questionMapper.selectCount(null);
        Long papers = paperMapper.selectCount(null);
        Long exams = examMapper.selectCount(null);
        Long records = recordMapper.selectCount(null);
        Long submittedCount = recordMapper.selectCount(new LambdaQueryWrapper<Entities.ExamRecord>()
                .eq(Entities.ExamRecord::getStatus, 1));
        List<Entities.ExamRecord> submitted = recordMapper.selectList(
                new LambdaQueryWrapper<Entities.ExamRecord>().eq(Entities.ExamRecord::getStatus, 1));
        int avg = submitted.isEmpty() ? 0
                : (int) Math.round(submitted.stream().mapToInt(r -> r.getScore() == null ? 0 : r.getScore())
                .average().orElse(0));
        return new StatDtos.AdminStat(users == null ? 0 : users, questions == null ? 0 : questions,
                papers == null ? 0 : papers, exams == null ? 0 : exams, records == null ? 0 : records,
                submittedCount == null ? 0 : submittedCount, avg);
    }

    // ---------------- 内部方法 ----------------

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
            book.setLastWrongAt(java.time.LocalDateTime.now());
            wrongBookMapper.insert(book);
        } else {
            book.setWrongTimes((book.getWrongTimes() == null ? 0 : book.getWrongTimes()) + 1);
            book.setLastWrongAt(java.time.LocalDateTime.now());
            wrongBookMapper.updateById(book);
        }
    }
}
