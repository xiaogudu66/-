package com.ks1.exam.service;

import com.ks1.exam.common.BizException;
import com.ks1.exam.domain.entity.Entities;
import com.ks1.exam.domain.mapper.SystemConfigMapper;
import com.ks1.exam.dto.ConfigDtos;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * 规则配置：后台可在线调整每日练习、周考的题量、时长、合格分与作答次数。
 * 未配置的项回退到 application.yml 中的默认值，保存后立即生效。
 */
@Service
@RequiredArgsConstructor
public class ConfigService {

    public static final String DAILY_QUESTION_COUNT = "daily.questionCount";
    public static final String DAILY_DURATION_MINUTES = "daily.durationMinutes";
    public static final String DAILY_PASS_SCORE = "daily.passScore";
    public static final String DAILY_MAX_ATTEMPTS = "daily.maxAttempts";
    public static final String DAILY_SKIP_WEEKEND = "daily.skipWeekend";
    public static final String DAILY_ENFORCE = "daily.enforce";
    public static final String WEEKLY_QUESTION_COUNT = "weekly.questionCount";
    public static final String WEEKLY_PASS_SCORE = "weekly.passScore";
    public static final String WEEKLY_DURATION_MINUTES = "weekly.durationMinutes";
    public static final String WEEKLY_MAX_ATTEMPTS = "weekly.maxAttempts";

    private final SystemConfigMapper configMapper;

    @Value("${ks1.daily-practice.question-count:20}")
    private int dailyQuestionCount;
    @Value("${ks1.daily-practice.duration-minutes:60}")
    private int dailyDurationMinutes;
    @Value("${ks1.daily-practice.pass-score:60}")
    private int dailyPassScore;
    @Value("${ks1.daily-practice.max-attempts:99}")
    private int dailyMaxAttempts;
    @Value("${ks1.daily-practice.skip-weekend:true}")
    private boolean dailySkipWeekend;
    @Value("${ks1.daily-practice.enforce:true}")
    private boolean dailyEnforce;
    @Value("${ks1.weekly-exam.question-count:40}")
    private int weeklyQuestionCount;
    @Value("${ks1.weekly-exam.pass-score:90}")
    private int weeklyPassScore;
    @Value("${ks1.weekly-exam.duration-minutes:60}")
    private int weeklyDurationMinutes;
    @Value("${ks1.weekly-exam.max-attempts:2}")
    private int weeklyMaxAttempts;

    private record Definition(String key, String label, String type, String defaultValue, String remark) {
    }

    private List<Definition> definitions() {
        return List.of(
                new Definition(DAILY_QUESTION_COUNT, "每日练习题目数", "number",
                        String.valueOf(dailyQuestionCount), "每日自动随机抽取的题目数量"),
                new Definition(DAILY_DURATION_MINUTES, "每日练习时长（分钟）", "number",
                        String.valueOf(dailyDurationMinutes), "单次答题限时"),
                new Definition(DAILY_PASS_SCORE, "每日练习合格分", "number",
                        String.valueOf(dailyPassScore), "达到该分数视为合格"),
                new Definition(DAILY_MAX_ATTEMPTS, "每日练习可重做次数", "number",
                        String.valueOf(dailyMaxAttempts), "当天允许作答的总次数"),
                new Definition(DAILY_SKIP_WEEKEND, "周末不强制练习", "switch",
                        String.valueOf(dailySkipWeekend), "开启后周六周日无需练习，可在节假日中单独设置调休"),
                new Definition(DAILY_ENFORCE, "未完成每日练习禁止考试", "switch",
                        String.valueOf(dailyEnforce), "开启后今日必练未完成不能参加其他考试"),
                new Definition(WEEKLY_QUESTION_COUNT, "周考试卷题目数", "number",
                        String.valueOf(weeklyQuestionCount), "每周日自动组卷的题目总数"),
                new Definition(WEEKLY_PASS_SCORE, "周考合格分", "number",
                        String.valueOf(weeklyPassScore), "低于该分数需补考"),
                new Definition(WEEKLY_DURATION_MINUTES, "周考答题时长（分钟）", "number",
                        String.valueOf(weeklyDurationMinutes), "周考单次答题限时"),
                new Definition(WEEKLY_MAX_ATTEMPTS, "周考作答次数（含补考）", "number",
                        String.valueOf(weeklyMaxAttempts), "默认 2 次，即首次考核 + 1 次补考")
        );
    }

    /** 全部规则（含默认值与当前生效值） */
    public List<ConfigDtos.ConfigItem> all() {
        Map<String, Entities.SystemConfig> saved = new HashMap<>();
        configMapper.selectList(null).forEach(row -> saved.put(row.getConfigKey(), row));
        return definitions().stream().map(def -> {
            Entities.SystemConfig row = saved.get(def.key());
            String value = row == null || !StringUtils.hasText(row.getConfigValue())
                    ? def.defaultValue() : row.getConfigValue().trim();
            return new ConfigDtos.ConfigItem(def.key(), def.label(), def.type(), value, def.defaultValue(),
                    def.remark());
        }).toList();
    }

    public String get(String key) {
        Entities.SystemConfig row = configMapper.selectById(key);
        if (row != null && StringUtils.hasText(row.getConfigValue())) {
            return row.getConfigValue().trim();
        }
        return definitions().stream().filter(d -> d.key().equals(key))
                .map(Definition::defaultValue).findFirst().orElse(null);
    }

    public int getInt(String key) {
        try {
            return Integer.parseInt(get(key));
        } catch (Exception e) {
            return definitions().stream().filter(d -> d.key().equals(key))
                    .map(Definition::defaultValue).map(this::parseInt).findFirst().orElse(0);
        }
    }

    public boolean getBool(String key) {
        String value = get(key);
        return "true".equalsIgnoreCase(value) || "1".equals(value);
    }

    public void save(Map<String, String> values) {
        if (values == null || values.isEmpty()) {
            throw new BizException("没有需要保存的配置");
        }
        Map<String, Definition> defs = new HashMap<>();
        definitions().forEach(d -> defs.put(d.key(), d));
        for (Map.Entry<String, String> entry : values.entrySet()) {
            Definition def = defs.get(entry.getKey());
            if (def == null) {
                continue;
            }
            String value = entry.getValue() == null ? "" : entry.getValue().trim();
            validate(def, value);
            Entities.SystemConfig row = configMapper.selectById(def.key());
            if (row == null) {
                row = new Entities.SystemConfig();
                row.setConfigKey(def.key());
                row.setConfigValue(value);
                row.setRemark(def.label());
                row.setUpdatedAt(LocalDateTime.now());
                configMapper.insert(row);
            } else {
                row.setConfigValue(value);
                row.setRemark(def.label());
                row.setUpdatedAt(LocalDateTime.now());
                configMapper.updateById(row);
            }
        }
    }

    private void validate(Definition def, String value) {
        if (!StringUtils.hasText(value)) {
            throw new BizException(def.label() + "不能为空");
        }
        if ("switch".equals(def.type())) {
            if (!"true".equalsIgnoreCase(value) && !"false".equalsIgnoreCase(value)
                    && !"1".equals(value) && !"0".equals(value)) {
                throw new BizException(def.label() + "只能为 true 或 false");
            }
            return;
        }
        Integer number;
        try {
            number = Integer.valueOf(value);
        } catch (NumberFormatException e) {
            throw new BizException(def.label() + "必须是数字");
        }
        int min = 0;
        int max = 500;
        if (DAILY_PASS_SCORE.equals(def.key()) || WEEKLY_PASS_SCORE.equals(def.key())) {
            max = 100;
        }
        if (DAILY_MAX_ATTEMPTS.equals(def.key())) {
            min = 1;
            max = 99;
        }
        if (WEEKLY_MAX_ATTEMPTS.equals(def.key())) {
            min = 1;
            max = 10;
        }
        if (DAILY_QUESTION_COUNT.equals(def.key()) || WEEKLY_QUESTION_COUNT.equals(def.key())) {
            min = 1;
            max = 200;
        }
        if (DAILY_DURATION_MINUTES.equals(def.key()) || WEEKLY_DURATION_MINUTES.equals(def.key())) {
            min = 1;
            max = 300;
        }
        if (number < min || number > max) {
            throw new BizException(def.label() + "取值范围为 " + min + " ~ " + max);
        }
    }

    private int parseInt(String value) {
        try {
            return Integer.parseInt(value);
        } catch (NumberFormatException e) {
            return 0;
        }
    }
}
