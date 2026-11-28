package com.ks1.exam.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.Data;

import java.time.LocalDateTime;
import java.util.List;

/**
 * 考试、作答与成绩相关对象
 */
public final class ExamDtos {

    private ExamDtos() {
    }

    @Data
    public static class SaveExamRequest {
        @NotNull(message = "请选择试卷")
        private Long paperId;
        @NotBlank(message = "请输入考试名称")
        private String title;
        @NotNull(message = "请选择开始时间")
        private LocalDateTime startAt;
        @NotNull(message = "请选择结束时间")
        private LocalDateTime endAt;
        private Integer durationMinutes = 60;
        private Integer passScore = 60;
        private Integer maxAttempts = 1;
        private Integer published = 0;
    }

    public record ExamRow(Long id, Long paperId, String paperTitle, String title, LocalDateTime startAt,
                          LocalDateTime endAt, Integer durationMinutes, Integer passScore, Integer maxAttempts,
                          Integer published, Integer questionCount, Integer totalScore, Integer dailyFlag,
                          Integer weeklyFlag) {
    }

    @Data
    public static class AnswerItem {
        @NotNull(message = "题目不能为空")
        private Long questionId;
        private String answerText;
    }

    @Data
    public static class SubmitRequest {
        private List<AnswerItem> answers;
        /** 答题过程中离开页面的次数（防作弊） */
        private Integer switchCount;
    }

    public record ExamPaperItem(Long questionId, Integer quType, String content, Integer score,
                                List<QuestionDtos.OptionView> options) {
    }

    public record StartResult(Long recordId, Long examId, String examTitle, Integer durationMinutes,
                              Integer totalCount, Integer totalScore, Integer remainSeconds,
                              List<ExamPaperItem> questions, List<AnswerItem> savedAnswers,
                              Integer dailyFlag) {
    }

    public record RecordRow(Long id, Long examId, String examTitle, Long userId, String userName,
                            Integer attemptNo, Integer status, Integer score, Integer totalScore,
                            Integer correctCount, Integer totalCount, Integer passScore,
                            LocalDateTime startedAt, LocalDateTime submittedAt, Integer costSeconds,
                            Integer switchCount) {
    }

    public record AnswerDetail(Long questionId, Integer quType, String content, String myAnswer,
                               String rightAnswer, Integer isCorrect, Integer score, Integer fullScore,
                               String analysis, List<QuestionDtos.OptionView> options) {
    }

    public record RecordDetail(RecordRow record, List<AnswerDetail> answers) {
    }
}
