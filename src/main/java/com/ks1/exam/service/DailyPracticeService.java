package com.ks1.exam.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.ks1.exam.common.BizException;
import com.ks1.exam.domain.entity.Entities;
import com.ks1.exam.domain.mapper.DailyPracticeMapper;
import com.ks1.exam.domain.mapper.DeptMapper;
import com.ks1.exam.domain.mapper.ExamMapper;
import com.ks1.exam.domain.mapper.ExamRecordMapper;
import com.ks1.exam.domain.mapper.HolidayMapper;
import com.ks1.exam.domain.mapper.PaperMapper;
import com.ks1.exam.domain.mapper.PaperQuestionMapper;
import com.ks1.exam.domain.mapper.QuestionMapper;
import com.ks1.exam.domain.mapper.UserMapper;
import com.ks1.exam.dto.DailyPracticeDtos;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.stream.Collectors;

/**
 * 每日固定练习：每个工作日自动随机抽取 20 道题生成试卷并推送给全体人员。
 * 练习计入考试/成绩/错题本体系，支持当天反复练习。
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class DailyPracticeService {

    private static final DateTimeFormatter DAY_TITLE = DateTimeFormatter.ofPattern("MM-dd");

    private final DailyPracticeMapper dailyPracticeMapper;
    private final HolidayMapper holidayMapper;
    private final QuestionMapper questionMapper;
    private final PaperMapper paperMapper;
    private final PaperQuestionMapper paperQuestionMapper;
    private final ExamMapper examMapper;
    private final ExamRecordMapper recordMapper;
    private final UserMapper userMapper;
    private final DeptMapper deptMapper;
    private final ConfigService configService;

    @Value("${ks1.daily-practice.enabled:true}")
    private boolean enabled;
    @Value("${ks1.daily-practice.cron:0 5 0 * * ?}")
    private String cron;

    /**
     * 生成指定日期的每日练习（已存在则不重复生成）。
     *
     * @param date  练习日期，空则今天
     * @param force 是否忽略节假日限制，立即生成
     */
    @Transactional
    public DailyPracticeDtos.GenerateResult generate(LocalDate date, boolean force) {
        if (!enabled) {
            return new DailyPracticeDtos.GenerateResult(false, null, "每日练习功能已关闭");
        }
        LocalDate target = date == null ? LocalDate.now() : date;
        Entities.DailyPractice exists = findByDate(target);
        if (exists != null) {
            return new DailyPracticeDtos.GenerateResult(false, toView(exists, null), "该日期已生成每日练习");
        }
        if (!force && !isRequiredDay(target)) {
            return new DailyPracticeDtos.GenerateResult(false, null,
                    target + " 为节假日或休息日，无需强制练习");
        }

        // 只从有选项的题目中抽题，避免练习页出现无选项的题目
        List<Entities.Question> all = questionMapper.selectList(new LambdaQueryWrapper<Entities.Question>()
                .inSql(Entities.Question::getId, "SELECT question_id FROM t_option"));
        if (all.isEmpty()) {
            return new DailyPracticeDtos.GenerateResult(false, null, "题库暂无题目，无法自动组卷");
        }
        Collections.shuffle(all);
        int count = Math.min(Math.max(1, configService.getInt(ConfigService.DAILY_QUESTION_COUNT)), all.size());
        List<Entities.Question> picked = all.subList(0, count);
        int scorePer = Math.max(1, 100 / count);
        int totalScore = scorePer * count;

        Entities.Paper paper = new Entities.Paper();
        paper.setTitle("每日练习-" + target);
        paper.setDescription("系统每日自动随机组卷，共 " + count + " 题，可反复练习");
        paper.setQuestionCount(count);
        paper.setTotalScore(totalScore);
        paper.setStatus(1);
        paperMapper.insert(paper);

        int sort = 1;
        for (Entities.Question q : picked) {
            Entities.PaperQuestion pq = new Entities.PaperQuestion();
            pq.setPaperId(paper.getId());
            pq.setQuestionId(q.getId());
            pq.setScore(scorePer);
            pq.setSortNo(sort++);
            paperQuestionMapper.insert(pq);
        }

        LocalDateTime startAt = target.atStartOfDay();
        LocalDateTime endAt = target.atTime(23, 59, 59);
        Entities.Exam exam = new Entities.Exam();
        exam.setPaperId(paper.getId());
        exam.setTitle("每日必练（" + target.format(DAY_TITLE) + "）");
        exam.setStartAt(startAt);
        exam.setEndAt(endAt);
        exam.setDurationMinutes(Math.max(1, configService.getInt(ConfigService.DAILY_DURATION_MINUTES)));
        exam.setPassScore(Math.min(Math.max(0, configService.getInt(ConfigService.DAILY_PASS_SCORE)), totalScore));
        exam.setMaxAttempts(Math.max(1, configService.getInt(ConfigService.DAILY_MAX_ATTEMPTS)));
        exam.setPublished(1);
        exam.setDailyFlag(1);
        examMapper.insert(exam);

        Entities.DailyPractice practice = new Entities.DailyPractice();
        practice.setPracticeDate(target);
        practice.setTitle("每日必练（" + target.format(DAY_TITLE) + "）");
        practice.setPaperId(paper.getId());
        practice.setExamId(exam.getId());
        practice.setQuestionCount(count);
        practice.setTotalScore(totalScore);
        practice.setStatus(1);
        try {
            dailyPracticeMapper.insert(practice);
        } catch (DuplicateKeyException e) {
            // 定时任务与启动补偿同时触发时，以已存在的记录为准，并清理本次多余的试卷
            paperQuestionMapper.delete(new LambdaQueryWrapper<Entities.PaperQuestion>()
                    .eq(Entities.PaperQuestion::getPaperId, paper.getId()));
            paperMapper.deleteById(paper.getId());
            examMapper.deleteById(exam.getId());
            Entities.DailyPractice current = findByDate(target);
            return new DailyPracticeDtos.GenerateResult(false, current == null ? null : toView(current, null),
                    "该日期已生成每日练习");
        }
        log.info("已生成 {} 每日练习，共 {} 题，推送全体人员", target, count);
        return new DailyPracticeDtos.GenerateResult(true, toView(practice, null),
                "已生成 " + target + " 每日练习，共 " + count + " 题");
    }

    /** 今天是否必须参加练习（节假日、休息日不需要） */
    public boolean isRequiredDay(LocalDate date) {
        LocalDate target = date == null ? LocalDate.now() : date;
        Entities.Holiday holiday = holidayMapper.selectOne(new LambdaQueryWrapper<Entities.Holiday>()
                .eq(Entities.Holiday::getHolidayDate, target)
                .last("limit 1"));
        if (holiday != null) {
            return holiday.getDayType() != null && holiday.getDayType() == 2;
        }
        if (configService.getBool(ConfigService.DAILY_SKIP_WEEKEND)) {
            DayOfWeek week = target.getDayOfWeek();
            return week != DayOfWeek.SATURDAY && week != DayOfWeek.SUNDAY;
        }
        return true;
    }

    /** 学员端：今日练习与我的完成情况 */
    public DailyPracticeDtos.DailyPracticeView today(Long userId) {
        Entities.DailyPractice practice = findByDate(LocalDate.now());
        return practice == null ? null : toView(practice, userId);
    }

    /** 学员端：最近一段时间的练习记录 */
    public List<DailyPracticeDtos.DailyPracticeView> history(Long userId, int days) {
        int span = Math.max(1, Math.min(days, 180));
        List<Entities.DailyPractice> list = dailyPracticeMapper.selectList(
                new LambdaQueryWrapper<Entities.DailyPractice>()
                        .ge(Entities.DailyPractice::getPracticeDate, LocalDate.now().minusDays(span - 1L))
                        .orderByDesc(Entities.DailyPractice::getPracticeDate));
        return list.stream().map(p -> toView(p, userId)).toList();
    }

    /** 管理端：最近练习及参与情况 */
    public List<DailyPracticeDtos.AdminPracticeRow> adminList(int days) {
        int span = Math.max(1, Math.min(days, 180));
        List<Entities.DailyPractice> list = dailyPracticeMapper.selectList(
                new LambdaQueryWrapper<Entities.DailyPractice>()
                        .ge(Entities.DailyPractice::getPracticeDate, LocalDate.now().minusDays(span - 1L))
                        .orderByDesc(Entities.DailyPractice::getPracticeDate));
        if (list.isEmpty()) {
            return List.of();
        }
        List<Long> examIds = list.stream().map(Entities.DailyPractice::getExamId).toList();
        List<Entities.ExamRecord> records = recordMapper.selectList(
                new LambdaQueryWrapper<Entities.ExamRecord>().in(Entities.ExamRecord::getExamId, examIds));
        Map<Long, List<Entities.ExamRecord>> byExam = records.stream()
                .collect(Collectors.groupingBy(Entities.ExamRecord::getExamId));

        List<DailyPracticeDtos.AdminPracticeRow> rows = new ArrayList<>();
        for (Entities.DailyPractice p : list) {
            List<Entities.ExamRecord> list2 = byExam.getOrDefault(p.getExamId(), List.of());
            long participants = list2.stream().map(Entities.ExamRecord::getUserId).distinct().count();
            long completed = list2.stream()
                    .filter(r -> r.getStatus() != null && r.getStatus() == 1)
                    .map(Entities.ExamRecord::getUserId).distinct().count();
            rows.add(new DailyPracticeDtos.AdminPracticeRow(p.getId(), p.getPracticeDate(), p.getTitle(),
                    p.getExamId(), p.getPaperId(), p.getQuestionCount(), p.getTotalScore(),
                    (int) participants, (int) completed, p.getCreatedAt()));
        }
        return rows;
    }

    /** 管理端：某日练习的参与明细（全体启用用户） */
    public DailyPracticeDtos.ParticipationView participation(Long practiceId) {
        Entities.DailyPractice practice = dailyPracticeMapper.selectById(practiceId);
        if (practice == null) {
            throw new BizException("每日练习不存在");
        }
        List<Entities.User> users = userMapper.selectList(new LambdaQueryWrapper<Entities.User>()
                .eq(Entities.User::getEnabled, 1)
                .orderByAsc(Entities.User::getId));
        List<Entities.ExamRecord> records = recordMapper.selectList(
                new LambdaQueryWrapper<Entities.ExamRecord>()
                        .eq(Entities.ExamRecord::getExamId, practice.getExamId()));
        Map<Long, List<Entities.ExamRecord>> byUser = records.stream()
                .collect(Collectors.groupingBy(Entities.ExamRecord::getUserId));
        Map<Long, String> deptNames = new HashMap<>();
        deptMapper.selectList(null).forEach(d -> deptNames.put(d.getId(), d.getDeptName()));

        List<DailyPracticeDtos.ParticipationRow> rows = new ArrayList<>();
        int completedUsers = 0;
        for (Entities.User user : users) {
            List<Entities.ExamRecord> mine = byUser.getOrDefault(user.getId(), List.of());
            List<Entities.ExamRecord> submitted = mine.stream()
                    .filter(r -> r.getStatus() != null && r.getStatus() == 1).toList();
            boolean done = !submitted.isEmpty();
            if (done) {
                completedUsers++;
            }
            int best = submitted.stream().mapToInt(r -> r.getScore() == null ? 0 : r.getScore()).max().orElse(0);
            LocalDateTime last = submitted.stream().map(Entities.ExamRecord::getSubmittedAt)
                    .filter(Objects::nonNull).max(LocalDateTime::compareTo).orElse(null);
            rows.add(new DailyPracticeDtos.ParticipationRow(user.getId(), user.getUsername(), user.getRealName(),
                    user.getDeptId() == null ? null : deptNames.get(user.getDeptId()), mine.size(), best,
                    done, last));
        }
        return new DailyPracticeDtos.ParticipationView(practice.getId(), practice.getPracticeDate(),
                practice.getTitle(), users.size(), completedUsers, rows);
    }

    public DailyPracticeDtos.ConfigView config() {
        return new DailyPracticeDtos.ConfigView(enabled, cron,
                configService.getInt(ConfigService.DAILY_QUESTION_COUNT),
                configService.getInt(ConfigService.DAILY_DURATION_MINUTES),
                configService.getInt(ConfigService.DAILY_PASS_SCORE),
                configService.getInt(ConfigService.DAILY_MAX_ATTEMPTS),
                configService.getBool(ConfigService.DAILY_SKIP_WEEKEND),
                configService.getBool(ConfigService.DAILY_ENFORCE));
    }

    /**
     * 非节假日强制参与：今日必练未完成时，不允许参加其他考试。
     */
    public void assertTodayCompleted(Long userId) {
        if (!enabled || !configService.getBool(ConfigService.DAILY_ENFORCE) || userId == null) {
            return;
        }
        if (!isRequiredDay(LocalDate.now())) {
            return;
        }
        Entities.DailyPractice practice = findByDate(LocalDate.now());
        if (practice == null) {
            return;
        }
        Long done = recordMapper.selectCount(new LambdaQueryWrapper<Entities.ExamRecord>()
                .eq(Entities.ExamRecord::getExamId, practice.getExamId())
                .eq(Entities.ExamRecord::getUserId, userId)
                .eq(Entities.ExamRecord::getStatus, 1));
        if (done == null || done == 0) {
            throw new BizException("今日每日必练尚未完成，请先完成今日练习后再参加其他考试");
        }
    }

    public List<DailyPracticeDtos.HolidayRow> listHolidays(Integer year) {
        int targetYear = year == null ? LocalDate.now().getYear() : year;
        LocalDate from = LocalDate.of(targetYear, 1, 1);
        LocalDate to = LocalDate.of(targetYear, 12, 31);
        return holidayMapper.selectList(new LambdaQueryWrapper<Entities.Holiday>()
                        .ge(Entities.Holiday::getHolidayDate, from)
                        .le(Entities.Holiday::getHolidayDate, to)
                        .orderByAsc(Entities.Holiday::getHolidayDate))
                .stream()
                .map(h -> new DailyPracticeDtos.HolidayRow(h.getId(), h.getHolidayDate(), h.getHolidayName(),
                        h.getDayType(), h.getRemark()))
                .toList();
    }

    public Long saveHoliday(Long id, DailyPracticeDtos.SaveHolidayRequest request) {
        if (request.getHolidayDate() == null) {
            throw new BizException("请选择日期");
        }
        Entities.Holiday exists = holidayMapper.selectOne(new LambdaQueryWrapper<Entities.Holiday>()
                .eq(Entities.Holiday::getHolidayDate, request.getHolidayDate())
                .last("limit 1"));
        if (exists != null && !Objects.equals(exists.getId(), id)) {
            throw new BizException("该日期已配置节假日/调休");
        }
        Entities.Holiday holiday = new Entities.Holiday();
        holiday.setHolidayDate(request.getHolidayDate());
        holiday.setHolidayName(StringUtils.hasText(request.getHolidayName())
                ? request.getHolidayName().trim() : (request.getDayType() != null && request.getDayType() == 2
                ? "调休上班" : "节假日"));
        holiday.setDayType(request.getDayType() == null ? 1 : request.getDayType());
        holiday.setRemark(request.getRemark());
        if (id == null) {
            holidayMapper.insert(holiday);
            return holiday.getId();
        }
        Entities.Holiday db = holidayMapper.selectById(id);
        if (db == null) {
            throw new BizException("节假日配置不存在");
        }
        holiday.setId(id);
        holidayMapper.updateById(holiday);
        return id;
    }

    public void deleteHoliday(Long id) {
        holidayMapper.deleteById(id);
    }

    /** 供定时任务使用的每日生成入口 */
    public void generateToday() {
        try {
            DailyPracticeDtos.GenerateResult result = generate(LocalDate.now(), false);
            log.info("每日练习自动生成：{}", result.message());
        } catch (Exception e) {
            log.error("每日练习自动生成失败：{}", e.getMessage(), e);
        }
    }

    // ---------------- 内部方法 ----------------

    private Entities.DailyPractice findByDate(LocalDate date) {
        return dailyPracticeMapper.selectOne(new LambdaQueryWrapper<Entities.DailyPractice>()
                .eq(Entities.DailyPractice::getPracticeDate, date)
                .last("limit 1"));
    }

    private DailyPracticeDtos.DailyPracticeView toView(Entities.DailyPractice practice, Long userId) {
        Entities.Exam exam = examMapper.selectById(practice.getExamId());
        List<Entities.ExamRecord> records = userId == null ? List.of()
                : recordMapper.selectList(new LambdaQueryWrapper<Entities.ExamRecord>()
                .eq(Entities.ExamRecord::getExamId, practice.getExamId())
                .eq(Entities.ExamRecord::getUserId, userId));
        List<Entities.ExamRecord> submitted = records.stream()
                .filter(r -> r.getStatus() != null && r.getStatus() == 1).toList();
        boolean completed = !submitted.isEmpty();
        int best = submitted.stream().mapToInt(r -> r.getScore() == null ? 0 : r.getScore()).max().orElse(0);
        Long lastRecordId = submitted.stream().max((a, b) -> Long.compare(
                a.getId() == null ? 0 : a.getId(), b.getId() == null ? 0 : b.getId()))
                .map(Entities.ExamRecord::getId).orElse(null);
        String status;
        if (completed) {
            status = "DONE";
        } else if (practice.getPracticeDate().isBefore(LocalDate.now())) {
            status = "MISSED";
        } else {
            status = "PENDING";
        }
        return new DailyPracticeDtos.DailyPracticeView(practice.getId(), practice.getPracticeDate(),
                practice.getTitle(), practice.getExamId(), practice.getQuestionCount(), practice.getTotalScore(),
                exam == null ? configService.getInt(ConfigService.DAILY_DURATION_MINUTES) : exam.getDurationMinutes(),
                exam == null ? configService.getInt(ConfigService.DAILY_PASS_SCORE) : exam.getPassScore(),
                isRequiredDay(practice.getPracticeDate()), completed, records.size(), best, lastRecordId, status,
                exam == null ? null : exam.getStartAt(), exam == null ? null : exam.getEndAt());
    }
}
