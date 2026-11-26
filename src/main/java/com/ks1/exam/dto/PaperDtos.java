package com.ks1.exam.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.Data;

import java.time.LocalDateTime;
import java.util.List;

/**
 * 试卷相关对象
 */
public final class PaperDtos {

    private PaperDtos() {
    }

    @Data
    public static class ItemRequest {
        @NotNull(message = "题目不能为空")
        private Long questionId;
        private Integer score = 5;
    }

    @Data
    public static class SavePaperRequest {
        @NotBlank(message = "请输入试卷名称")
        private String title;
        private String description;
        private List<ItemRequest> questions;
    }

    @Data
    public static class RandomPaperRequest {
        @NotBlank(message = "请输入试卷名称")
        private String title;
        private String description;
        /** 为空表示全部题库中随机 */
        private Long categoryId;
        private Integer count = 10;
        private Integer scorePerQuestion = 10;
    }

    public record PaperRow(Long id, String title, String description, Integer questionCount,
                           Integer totalScore, Integer status, LocalDateTime createdAt) {
    }

    public record PaperQuestionView(Long questionId, Integer score, Integer sortNo, Integer quType,
                                    String content, List<QuestionDtos.OptionView> options) {
    }

    public record PaperDetail(PaperRow paper, List<PaperQuestionView> questions) {
    }
}
