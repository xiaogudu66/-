package com.ks1.exam.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.ks1.exam.common.BizException;
import com.ks1.exam.domain.entity.Entities;
import com.ks1.exam.domain.mapper.CategoryMapper;
import com.ks1.exam.domain.mapper.ExamMapper;
import com.ks1.exam.domain.mapper.ExamRecordMapper;
import com.ks1.exam.domain.mapper.PaperMapper;
import com.ks1.exam.domain.mapper.PaperQuestionMapper;
import com.ks1.exam.domain.mapper.QuestionMapper;
import com.ks1.exam.domain.mapper.WeeklyConfigMapper;
import com.ks1.exam.dto.ConfigDtos;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * 周考服务：每周日自动生成，按六大题库组卷，90 分及格，当日一次补考机会。
 * 题量、时长、合格分、作答次数均可在后台"规则配置"中调整。
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class WeeklyExamService {

    private final ExamMapper examMapper;
    private final PaperMapper paperMapper;
    private final PaperQuestionMapper paperQuestionMapper;
    private final QuestionMapper questionMapper;
    private final ExamRecordMapper recordMapper;
    private final CategoryMapper categoryMapper;
    private final WeeklyConfigMapper weeklyConfigMapper;
    private final ConfigService configService;

    @Value("${ks1.weekly-exam.enabled:true}")
    private boolean enabled;

    /**
     * 每周日自动生成周考
     */
    @Scheduled(cron = "${ks1.weekly-exam.cron:0 0 1 * * SUN}")
    public void generateWeeklyExam() {
        if (!enabled) {
            return;
        }
        LocalDate today = LocalDate.now();
        if (today.getDayOfWeek().getValue() != 7) {
            return;
        }
        try {
            ConfigDtos.WeeklyGenerateResult result = createWeeklyExam(today);
            log.info("周考自动生成：{}", result.message());
        } catch (Exception e) {
            log.error("周考自动生成失败：{}", e.getMessage(), e);
        }
    }

    /**
     * 生成指定日期的周考（已存在则直接返回已有考试）。
     */
    @Transactional
    public ConfigDtos.WeeklyGenerateResult createWeeklyExam(LocalDate date) {
        LocalDate target = date == null ? LocalDate.now() : date;
        String title = "周考（" + target + "）";

        Entities.Exam exists = examMapper.selectOne(new LambdaQueryWrapper<Entities.Exam>()
                .eq(Entities.Exam::getWeeklyFlag, 1)
                .ge(Entities.Exam::getStartAt, target.atStartOfDay())
                .lt(Entities.Exam::getStartAt, target.plusDays(1).atStartOfDay())
                .last("limit 1"));
        if (exists != null) {
            Entities.Paper existPaper = paperMapper.selectById(exists.getPaperId());
            return new ConfigDtos.WeeklyGenerateResult(exists.getId(), exists.getTitle(),
                    existPaper == null ? 0 : existPaper.getQuestionCount(),
                    existPaper == null ? 0 : existPaper.getTotalScore(), "该日期周考已存在");
        }

        int targetCount = Math.max(1, configService.getInt(ConfigService.WEEKLY_QUESTION_COUNT));
        List<Long> questionIds = pickQuestions(targetCount);
        if (questionIds.isEmpty()) {
            throw new BizException("题库题目不足，无法生成周考试卷");
        }

        int totalScore = 100;
        int[] scores = distributeScore(totalScore, questionIds.size());

        Entities.Paper paper = new Entities.Paper();
        paper.setTitle(title);
        paper.setDescription("系统自动生成的周考试卷，共 " + questionIds.size() + " 题，满分 " + totalScore + " 分");
        paper.setQuestionCount(questionIds.size());
        paper.setTotalScore(totalScore);
        paper.setStatus(1);
        paperMapper.insert(paper);

        int sort = 1;
        for (int i = 0; i < questionIds.size(); i++) {
            Entities.PaperQuestion pq = new Entities.PaperQuestion();
            pq.setPaperId(paper.getId());
            pq.setQuestionId(questionIds.get(i));
            pq.setScore(scores[i]);
            pq.setSortNo(sort++);
            paperQuestionMapper.insert(pq);
        }

        Entities.Exam exam = new Entities.Exam();
        exam.setPaperId(paper.getId());
        exam.setTitle(title);
        exam.setStartAt(target.atStartOfDay());
        exam.setEndAt(target.atTime(23, 59, 59));
        exam.setDurationMinutes(Math.max(1, configService.getInt(ConfigService.WEEKLY_DURATION_MINUTES)));
        exam.setPassScore(Math.min(100, Math.max(0, configService.getInt(ConfigService.WEEKLY_PASS_SCORE))));
        exam.setMaxAttempts(Math.max(1, configService.getInt(ConfigService.WEEKLY_MAX_ATTEMPTS)));
        exam.setPublished(1);
        exam.setWeeklyFlag(1);
        examMapper.insert(exam);

        log.info("周考已生成：examId={}, paperId={}, 题目数={}", exam.getId(), paper.getId(), questionIds.size());
        return new ConfigDtos.WeeklyGenerateResult(exam.getId(), title, questionIds.size(), totalScore,
                "已生成 " + target + " 周考，共 " + questionIds.size() + " 题");
    }

    /** 周考组卷配置：按分类列出当前抽题数 */
    public List<ConfigDtos.WeeklyConfigItem> listWeeklyConfigs() {
        Map<Long, Integer> saved = new HashMap<>();
        weeklyConfigMapper.selectList(null).forEach(c -> saved.put(c.getCategoryId(), c.getQuestionCount()));
        return categoryMapper.selectList(new LambdaQueryWrapper<Entities.Category>()
                        .orderByAsc(Entities.Category::getSortNo).orderByAsc(Entities.Category::getId))
                .stream()
                .map(c -> new ConfigDtos.WeeklyConfigItem(c.getId(), c.getCategoryName(),
                        saved.getOrDefault(c.getId(), 0)))
                .toList();
    }

    /** 保存周考组卷配置（覆盖式保存，题数为 0 表示不参与组卷） */
    @Transactional
    public void saveWeeklyConfigs(List<ConfigDtos.WeeklyConfigItem> items) {
        if (items == null) {
            throw new BizException("请填写组卷配置");
        }
        int sum = items.stream().mapToInt(i -> i.questionCount() == null ? 0 : i.questionCount()).sum();
        if (sum <= 0) {
            throw new BizException("各组卷分类的抽题数不能全部为 0");
        }
        weeklyConfigMapper.delete(new LambdaQueryWrapper<>());
        int sort = 1;
        for (ConfigDtos.WeeklyConfigItem item : items) {
            if (item.categoryId() == null || item.questionCount() == null || item.questionCount() <= 0) {
                continue;
            }
            if (categoryMapper.selectById(item.categoryId()) == null) {
                throw new BizException("题库分类不存在：" + item.categoryId());
            }
            Entities.WeeklyConfig config = new Entities.WeeklyConfig();
            config.setCategoryId(item.categoryId());
            config.setQuestionCount(item.questionCount());
            config.setSortNo(sort++);
            weeklyConfigMapper.insert(config);
        }
    }

    /**
     * 按配置从各题库抽题；配置为空时按题库平均分配。题量不足时用其他题库补齐。
     */
    private List<Long> pickQuestions(int targetCount) {
        // 只从有选项的题目中组卷，避免答题页出现无选项的题目
        List<Entities.Question> all = questionMapper.selectList(new LambdaQueryWrapper<Entities.Question>()
                .inSql(Entities.Question::getId, "SELECT question_id FROM t_option"));
        if (all.isEmpty()) {
            return List.of();
        }
        Map<Long, List<Entities.Question>> byCategory = all.stream()
                .filter(q -> q.getCategoryId() != null)
                .collect(Collectors.groupingBy(Entities.Question::getCategoryId));
        byCategory.values().forEach(Collections::shuffle);

        List<Entities.WeeklyConfig> configs = weeklyConfigMapper.selectList(
                new LambdaQueryWrapper<Entities.WeeklyConfig>()
                        .orderByAsc(Entities.WeeklyConfig::getSortNo)
                        .orderByAsc(Entities.WeeklyConfig::getId));
        if (configs.isEmpty()) {
            configs = defaultConfigs(byCategory, targetCount);
        }

        List<Long> result = new ArrayList<>();
        Set<Long> used = new HashSet<>();
        for (Entities.WeeklyConfig config : configs) {
            int want = config.getQuestionCount() == null ? 0 : config.getQuestionCount();
            if (want <= 0 || config.getCategoryId() == null) {
                continue;
            }
            List<Entities.Question> pool = byCategory.getOrDefault(config.getCategoryId(), List.of());
            int taken = 0;
            for (Entities.Question q : pool) {
                if (taken >= want) {
                    break;
                }
                if (used.add(q.getId())) {
                    result.add(q.getId());
                    taken++;
                }
            }
        }

        if (result.size() < targetCount) {
            List<Entities.Question> rest = all.stream()
                    .filter(q -> !used.contains(q.getId()))
                    .collect(Collectors.toList());
            Collections.shuffle(rest);
            for (Entities.Question q : rest) {
                if (result.size() >= targetCount) {
                    break;
                }
                result.add(q.getId());
            }
        }
        if (result.size() > targetCount) {
            return new ArrayList<>(result.subList(0, targetCount));
        }
        return result;
    }

    /** 未配置组卷比例时，按题库数量平均分配题量 */
    private List<Entities.WeeklyConfig> defaultConfigs(Map<Long, List<Entities.Question>> byCategory, int targetCount) {
        List<Long> categoryIds = new ArrayList<>(byCategory.keySet());
        if (categoryIds.isEmpty()) {
            return List.of();
        }
        int base = targetCount / categoryIds.size();
        int remainder = targetCount % categoryIds.size();
        List<Entities.WeeklyConfig> configs = new ArrayList<>();
        for (int i = 0; i < categoryIds.size(); i++) {
            Entities.WeeklyConfig config = new Entities.WeeklyConfig();
            config.setCategoryId(categoryIds.get(i));
            config.setQuestionCount(base + (i < remainder ? 1 : 0));
            configs.add(config);
        }
        return configs;
    }

    /** 将满分平均分配到各题，余数优先分给前面的题目 */
    private int[] distributeScore(int totalScore, int count) {
        int base = totalScore / count;
        int remainder = totalScore % count;
        int[] scores = new int[count];
        for (int i = 0; i < count; i++) {
            scores[i] = base + (i < remainder ? 1 : 0);
        }
        return scores;
    }

    /**
     * 检查用户今日是否还有补考机会
     */
    public boolean hasMakeupChance(Long userId, Long examId) {
        Long attemptCount = recordMapper.selectCount(new LambdaQueryWrapper<Entities.ExamRecord>()
                .eq(Entities.ExamRecord::getExamId, examId)
                .eq(Entities.ExamRecord::getUserId, userId)
                .eq(Entities.ExamRecord::getStatus, 1));
        int max = Math.max(1, configService.getInt(ConfigService.WEEKLY_MAX_ATTEMPTS));
        return attemptCount != null && attemptCount < max;
    }

    /**
     * 两次均不及格时记录日志，便于管理员跟进
     */
    public void checkAndRecordFailure(Long userId, Long examId, Integer score) {
        int passScore = configService.getInt(ConfigService.WEEKLY_PASS_SCORE);
        if (score == null || score >= passScore) {
            return;
        }
        Long attemptCount = recordMapper.selectCount(new LambdaQueryWrapper<Entities.ExamRecord>()
                .eq(Entities.ExamRecord::getExamId, examId)
                .eq(Entities.ExamRecord::getUserId, userId)
                .eq(Entities.ExamRecord::getStatus, 1));
        int max = Math.max(1, configService.getInt(ConfigService.WEEKLY_MAX_ATTEMPTS));
        if (attemptCount != null && attemptCount >= max) {
            log.warn("用户{}周考作答{}次均未达到合格线，分数：{}", userId, attemptCount, score);
        }
    }
}
