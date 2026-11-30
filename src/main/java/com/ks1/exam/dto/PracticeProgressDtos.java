package com.ks1.exam.dto;

import jakarta.validation.constraints.NotBlank;
import lombok.Data;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

/**
 * 刷题进度：跨设备续刷
 */
public final class PracticeProgressDtos {

    private PracticeProgressDtos() {
    }

    /** 单题作答状态 */
    @Data
    public static class AnswerState {
        /** 选择的选项字母，如 ["A","C"] */
        private List<String> chosen;
        /** 是否答对 */
        private Boolean correct;
        /** 作答时间（毫秒时间戳），用于多端合并 */
        private Long at;
    }

    /** 上报进度 */
    @Data
    public static class SaveRequest {
        @NotBlank(message = "缺少练习标识")
        private String drillKey;
        private Long categoryId;
        /** 本轮题目顺序 */
        private List<Long> questionIds;
        /** 当前题号（从 0 开始） */
        private Integer index;
        /** 最近作答题目ID */
        private Long lastQuestionId;
        private Integer round;
        /** 题目ID -> 作答状态 */
        private Map<String, AnswerState> answers;
    }

    /** 进度视图 */
    public record ProgressView(String drillKey, Long categoryId, List<Long> questionIds,
                               Integer index, Long lastQuestionId, Integer round,
                               Map<String, AnswerState> answers, LocalDateTime updatedAt) {
    }
}
