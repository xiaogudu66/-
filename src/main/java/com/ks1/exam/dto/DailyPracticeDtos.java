package com.ks1.exam.dto;

import jakarta.validation.constraints.NotNull;
import lombok.Data;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

/**
 * 每日固定练习、节假日与参与情况
 */
public final class DailyPracticeDtos {

    private DailyPracticeDtos() {
    }

    /** 学员端每日练习卡片 */
    public record DailyPracticeView(Long id, LocalDate practiceDate, String title, Long examId,
                                    Integer questionCount, Integer totalScore, Integer durationMinutes,
                                    Integer passScore, Boolean requiredDay, Boolean completed, Integer attemptCount,
                                    Integer bestScore, Long lastRecordId, String status, LocalDateTime startAt,
                                    LocalDateTime endAt) {
    }

    /** 管理端每日练习列表 */
    public record AdminPracticeRow(Long id, LocalDate practiceDate, String title, Long examId, Long paperId,
                                   Integer questionCount, Integer totalScore, Integer participantCount,
                                   Integer completedCount, LocalDateTime createdAt) {
    }

    public record ParticipationRow(Long userId, String username, String realName, String deptName,
                                   Integer attemptCount, Integer bestScore, Boolean completed,
                                   LocalDateTime lastSubmittedAt) {
    }

    public record ParticipationView(Long practiceId, LocalDate practiceDate, String title, Integer totalUsers,
                                    Integer completedUsers, List<ParticipationRow> rows) {
    }

    public record ConfigView(Boolean enabled, String cron, Integer questionCount, Integer durationMinutes,
                             Integer passScore, Integer maxAttempts, Boolean skipWeekend, Boolean enforce) {
    }

    public record HolidayRow(Long id, LocalDate holidayDate, String holidayName, Integer dayType, String remark) {
    }

    @Data
    public static class SaveHolidayRequest {
        @NotNull(message = "请选择日期")
        private LocalDate holidayDate;
        private String holidayName;
        /** 1=节假日 2=调休上班 */
        private Integer dayType = 1;
        private String remark;
    }

    /** 管理端立即生成练习的返回 */
    public record GenerateResult(Boolean created, DailyPracticeView practice, String message) {
    }
}
