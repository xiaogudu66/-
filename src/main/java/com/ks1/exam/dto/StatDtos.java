package com.ks1.exam.dto;

import java.time.LocalDateTime;
import java.util.List;

/**
 * 错题本与统计
 */
public final class StatDtos {

    private StatDtos() {
    }

    public record WrongBookRow(Long id, Long questionId, String content, Integer quType, String categoryName,
                               Integer wrongTimes, LocalDateTime lastWrongAt, String analysis,
                               List<QuestionDtos.OptionView> options) {
    }

    /** 收藏题列表行 */
    public record FavoriteRow(Long id, Long questionId, String content, Integer quType, String categoryName,
                              String analysis, LocalDateTime createdAt, List<QuestionDtos.OptionView> options) {
    }

    public record StudentStat(long examCount, long recordCount, int avgScore, int bestScore,
                              long passCount, long wrongCount) {
    }

    /** 个人学习看板：最近 7 天答题量与正确率趋势、薄弱题库 */
    public record DailyTrendRow(String day, int answerCount, int correctCount) {
    }

    public record WeakCategoryRow(Long categoryId, String categoryName, int answerCount, int wrongCount) {
    }

    /** 个人学习看板：最近 7 天趋势与薄弱题库 */
    public record StudentTrend(List<DailyTrendRow> trend, List<WeakCategoryRow> weakCategories) {
    }

    public record AdminStat(long userCount, long questionCount, long paperCount, long examCount,
                            long recordCount, long submittedCount, int avgScore) {
    }

    /** 错题重练题目（不暴露正确答案） */
    public record WrongPracticeQuestion(Long questionId, Integer quType, String content, String categoryName,
                                        List<QuestionDtos.OptionView> options) {
    }

    /** 错题重练判分明细（含标准答案与解析） */
    public record WrongCheckItem(Long questionId, Integer quType, String content, String myAnswer,
                                 String rightAnswer, Integer isCorrect, String analysis,
                                 List<QuestionDtos.OptionView> options) {
    }

    public record WrongCheckResult(Integer total, Integer correct, Integer wrong, Integer remainWrong,
                                   List<WrongCheckItem> items) {
    }
}
