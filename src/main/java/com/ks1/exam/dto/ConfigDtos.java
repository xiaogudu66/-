package com.ks1.exam.dto;

import lombok.Data;

import java.util.List;
import java.util.Map;

/**
 * 后台规则配置、周考组卷配置、操作日志与公告
 */
public final class ConfigDtos {

    private ConfigDtos() {
    }

    /** 单项规则配置；type 为 number / switch，便于小程序渲染 */
    public record ConfigItem(String key, String label, String type, String value, String defaultValue, String remark) {
    }

    public record WeeklyConfigItem(Long categoryId, String categoryName, Integer questionCount) {
    }

    @Data
    public static class SaveConfigRequest {
        private Map<String, String> values;
    }

    @Data
    public static class SaveWeeklyConfigRequest {
        private List<WeeklyConfigItem> items;
    }

    public record LogRow(Long id, String userName, String action, String detail,
                         java.time.LocalDateTime createdAt) {
    }

    public record NoticeRow(Long id, String title, String content, String publisherName, Integer status,
                            java.time.LocalDateTime createdAt) {
    }

    @Data
    public static class SaveNoticeRequest {
        private String title;
        private String content;
        /** 1发布 0草稿 */
        private Integer status = 1;
    }

    public record WeeklyGenerateResult(Long examId, String title, Integer questionCount, Integer totalScore,
                                       String message) {
    }
}
