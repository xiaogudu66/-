package com.ks1.exam.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.Data;

import java.time.LocalDateTime;
import java.util.List;

/**
 * 题库：分类、题目、选项
 */
public final class QuestionDtos {

    private QuestionDtos() {
    }

    /** 题库浏览分页结果 */
    public record QuestionPageResult(long total, List<QuestionView> records) {
    }

    /** 学员端题库分类与题量统计 */
    public record CategoryStat(Long categoryId, String categoryName, String remark, long questionCount) {
    }

    @Data
    public static class SaveCategoryRequest {
        @NotBlank(message = "请输入分类名称")
        private String categoryName;
        private Integer sortNo = 0;
        private String remark;
    }

    @Data
    public static class OptionRequest {
        @NotBlank(message = "选项内容不能为空")
        private String optionText;
        private Integer isRight = 0;
    }

    @Data
    public static class SaveQuestionRequest {
        @NotNull(message = "请选择分类")
        private Long categoryId;
        /** 1单选 2多选 3判断 */
        @NotNull(message = "请选择题型")
        private Integer quType;
        @NotBlank(message = "请输入题干")
        private String content;
        private String analysis;
        /** 难度：1简单 2中等 3困难 */
        private Integer difficulty = 2;
        /** 考点标签，多个用逗号分隔 */
        private String tags;
        private List<OptionRequest> options;
    }

    public record OptionView(Long id, String optionText, Integer isRight, Integer sortNo) {
    }

    /** 题库导入单题（分类可填 id 或名称，类别不存在时自动创建） */
    @Data
    public static class ImportItem {
        private Long categoryId;
        private String categoryName;
        /** 1单选 2多选 3判断 */
        private Integer quType;
        private String content;
        private String analysis;
        /** 选项文本数组，如 ["选项A","选项B","选项C","选项D"] */
        private List<String> options;
        /** 可选：答案字母，如 A 或 AB；填写后自动标记正确选项 */
        private String answer;
        /** 难度：1简单 2中等 3困难 */
        private Integer difficulty;
        /** 考点标签，多个用逗号分隔 */
        private String tags;
    }

    public record QuestionView(Long id, Long categoryId, String categoryName, Integer quType, String content,
                               String analysis, List<OptionView> options, LocalDateTime updatedAt,
                               Integer difficulty, String tags) {
    }

    /** 题库练习题目（含选项，不含正确答案） */
    public record PracticeQuestion(Long questionId, Integer quType, String content, String categoryName,
                                   List<OptionView> options, int index, int totalCount) {
    }

    /** 提交单题答案请求 */
    @Data
    public static class PracticeCheckRequest {
        @NotNull(message = "题目ID不能为空")
        private Long questionId;
        /** 用户选择的选项ID列表（多选用逗号分隔） */
        @NotBlank(message = "请选择答案")
        private String answerText;
    }

    /** 单题检查结果 */
    public record PracticeCheckResult(Long questionId, boolean isCorrect, String rightAnswer,
                                      String analysis, List<OptionView> options) {
    }
}
