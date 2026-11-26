package com.ks1.exam.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.ks1.exam.common.BizException;
import com.ks1.exam.domain.entity.Entities;
import com.ks1.exam.domain.mapper.*;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

/**
 * 周考服务：每周日自动生成，40题智能组卷，90分及格，当日一次补考机会
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class WeeklyExamService {

    private final ExamMapper examMapper;
    private final PaperMapper paperMapper;
    private final PaperQuestionMapper paperQuestionMapper;
    private final QuestionMapper questionMapper;
    private final UserMapper userMapper;
    private final ExamRecordMapper recordMapper;

    @Value("${ks1.weekly-exam.enabled:true}")
    private boolean enabled;

    @Value("${ks1.weekly-exam.pass-score:90}")
    private int passScore;

    @Value("${ks1.weekly-exam.duration-minutes:60}")
    private int durationMinutes;

    /**
     * 每周日凌晨1点自动生成周考
     */
    @Scheduled(cron = "0 0 1 * * SUN")
    public void generateWeeklyExam() {
        if (!enabled) {
            return;
        }
        LocalDate today = LocalDate.now();
        // 周日生成当周周考
        if (today.getDayOfWeek().getValue() != 7) {
            return;
        }
        try {
            createWeeklyExam(today);
            log.info("周考自动生成成功：{}", today);
        } catch (Exception e) {
            log.error("周考自动生成失败：{}", e.getMessage(), e);
        }
    }

    @Transactional
    public void createWeeklyExam(LocalDate date) {
        String title = "周考（" + date + "）";
        
        // 检查是否已生成
        Long count = examMapper.selectCount(new LambdaQueryWrapper<Entities.Exam>()
                .eq(Entities.Exam::getWeeklyFlag, 1)
                .ge(Entities.Exam::getStartAt, date.atStartOfDay())
                .lt(Entities.Exam::getEndAt, date.plusDays(1).atStartOfDay()));
        if (count != null && count > 0) {
            log.info("该日期周考已存在：{}", date);
            return;
        }

        // 从六大题库按配置比例抽题
        List<Entities.WeeklyConfig> configs = getWeeklyConfigs();
        List<Long> allQuestionIds = new ArrayList<>();
        
        for (Entities.WeeklyConfig config : configs) {
            List<Entities.Question> questions = questionMapper.selectList(
                    new LambdaQueryWrapper<Entities.Question>()
                            .eq(Entities.Question::getCategoryId, config.getCategoryId())
                            .last("ORDER BY RAND() LIMIT " + config.getQuestionCount()));
            allQuestionIds.addAll(questions.stream().map(Entities.Question::getId).collect(Collectors.toList()));
        }

        if (allQuestionIds.isEmpty()) {
            throw new BizException("题库题目不足，无法生成周考试卷");
        }

        // 创建试卷
        Entities.Paper paper = new Entities.Paper();
        paper.setTitle(title);
        paper.setDescription("系统自动生成的周考试卷");
        paper.setQuestionCount(allQuestionIds.size());
        int totalScore = allQuestionIds.size() * 2; // 每题2分，满分80或根据实际调整
        paper.setTotalScore(totalScore);
        paper.setStatus(1);
        paperMapper.insert(paper);

        // 添加试卷题目
        int sort = 1;
        for (Long qid : allQuestionIds) {
            Entities.PaperQuestion pq = new Entities.PaperQuestion();
            pq.setPaperId(paper.getId());
            pq.setQuestionId(qid);
            pq.setScore(2);
            pq.setSortNo(sort++);
            paperQuestionMapper.insert(pq);
        }

        // 创建考试（周日全天开放）
        Entities.Exam exam = new Entities.Exam();
        exam.setPaperId(paper.getId());
        exam.setTitle(title);
        exam.setStartAt(date.atTime(0, 0, 0));
        exam.setEndAt(date.atTime(23, 59, 59));
        exam.setDurationMinutes(durationMinutes);
        exam.setPassScore(passScore);
        exam.setMaxAttempts(2); // 首次+补考共2次
        exam.setPublished(1);
        exam.setWeeklyFlag(1);
        examMapper.insert(exam);

        log.info("周考已生成：examId={}, paperId={}, 题目数={}", exam.getId(), paper.getId(), allQuestionIds.size());
    }

    /**
     * 获取周考组卷配置
     */
    private List<Entities.WeeklyConfig> getWeeklyConfigs() {
        // 从数据库读取t_weekly_config表配置
        // 如果没有配置，使用默认分配
        List<Entities.WeeklyConfig> configs = new ArrayList<>();
        
        // 示例配置：按分类ID分配题数，总计40题
        Map<Long, Integer> distribution = Map.of(
            1L, 10,  // 安全生产 10题
            2L, 8,   // 消防知识 8题
            3L, 7,   // 操作规程 7题
            4L, 5,   // 其他分类 5题
            5L, 5,
            6L, 5
        );

        for (Map.Entry<Long, Integer> entry : distribution.entrySet()) {
            Entities.WeeklyConfig config = new Entities.WeeklyConfig();
            config.setCategoryId(entry.getKey());
            config.setQuestionCount(entry.getValue());
            configs.add(config);
        }

        return configs;
    }

    /**
     * 检查用户今日是否还有补考机会
     */
    public boolean hasMakeupChance(Long userId, Long examId) {
        Long attemptCount = recordMapper.selectCount(new LambdaQueryWrapper<Entities.ExamRecord>()
                .eq(Entities.ExamRecord::getExamId, examId)
                .eq(Entities.ExamRecord::getUserId, userId)
                .eq(Entities.ExamRecord::getStatus, 1)); // 已交卷
        
        return attemptCount != null && attemptCount < 2;
    }

    /**
     * 检查是否需要记录不及格
     */
    public void checkAndRecordFailure(Long userId, Long examId, Integer score) {
        if (score < passScore) {
            Long attemptCount = recordMapper.selectCount(new LambdaQueryWrapper<Entities.ExamRecord>()
                    .eq(Entities.ExamRecord::getExamId, examId)
                    .eq(Entities.ExamRecord::getUserId, userId)
                    .eq(Entities.ExamRecord::getStatus, 1));
            
            if (attemptCount != null && attemptCount >= 2) {
                // 两次都不及格，记录到错题本或其他机制
                log.warn("用户{}周考两次不及格，分数：{}", userId, score);
                // 可以在这里添加额外逻辑，如通知管理员、记录档案等
            }
        }
    }
}
