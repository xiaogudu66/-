package com.ks1.exam.domain.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import com.fasterxml.jackson.annotation.JsonIgnore;
import lombok.Data;

import java.time.LocalDate;
import java.time.LocalDateTime;

/**
 * 全部实体集中定义。表名、字段均为本系统自研设计。
 */
public final class Entities {

    private Entities() {
    }

    /** 部门 */
    @Data
    @TableName("t_dept")
    public static class Dept {
        @TableId(type = IdType.AUTO)
        private Long id;
        private String deptName;
        private Long parentId;
        private Integer sortNo;
        private LocalDateTime createdAt;
    }

    /** 用户 */
    @Data
    @TableName("t_user")
    public static class User {
        @TableId(type = IdType.AUTO)
        private Long id;
        private String username;
        @JsonIgnore
        private String passwordHash;
        /** 手机号：微信授权登录的唯一定位依据，也用于指定超级管理员 */
        private String phone;
        /** 微信 openid，仅服务端使用 */
        @JsonIgnore
        private String openid;
        private String realName;
        private Long deptId;
        private String roleCode;
        private Integer enabled;
        private LocalDateTime createdAt;
        private LocalDateTime updatedAt;
    }

    /** 题库分类 */
    @Data
    @TableName("t_category")
    public static class Category {
        @TableId(type = IdType.AUTO)
        private Long id;
        private String categoryName;
        private Integer sortNo;
        private String remark;
        private LocalDateTime createdAt;
    }

    /** 题目 */
    @Data
    @TableName("t_question")
    public static class Question {
        @TableId(type = IdType.AUTO)
        private Long id;
        private Long categoryId;
        private Integer quType;
        private String content;
        private String analysis;
        private LocalDateTime createdAt;
        private LocalDateTime updatedAt;
    }

    /** 题目选项 */
    @Data
    @TableName("t_option")
    public static class QuestionOption {
        @TableId(type = IdType.AUTO)
        private Long id;
        private Long questionId;
        private String optionText;
        private Integer isRight;
        private Integer sortNo;
    }

    /** 试卷 */
    @Data
    @TableName("t_paper")
    public static class Paper {
        @TableId(type = IdType.AUTO)
        private Long id;
        private String title;
        private String description;
        private Integer questionCount;
        private Integer totalScore;
        private Integer status;
        private LocalDateTime createdAt;
    }

    /** 试卷题目 */
    @Data
    @TableName("t_paper_question")
    public static class PaperQuestion {
        @TableId(type = IdType.AUTO)
        private Long id;
        private Long paperId;
        private Long questionId;
        private Integer score;
        private Integer sortNo;
    }

    /** 考试 */
    @Data
    @TableName("t_exam")
    public static class Exam {
        @TableId(type = IdType.AUTO)
        private Long id;
        private Long paperId;
        private String title;
        private LocalDateTime startAt;
        private LocalDateTime endAt;
        private Integer durationMinutes;
        private Integer passScore;
        private Integer maxAttempts;
        private Integer published;
        /** 1=每日练习自动生成，0=普通考试 */
        private Integer dailyFlag;
        /** 1=周考自动生成 */
        private Integer weeklyFlag;
        private LocalDateTime createdAt;
    }

    /** 考试记录 */
    @Data
    @TableName("t_exam_record")
    public static class ExamRecord {
        @TableId(type = IdType.AUTO)
        private Long id;
        private Long examId;
        private Long paperId;
        private Long userId;
        private Integer attemptNo;
        private Integer status;
        private Integer score;
        private Integer correctCount;
        private Integer totalCount;
        private LocalDateTime startedAt;
        private LocalDateTime submittedAt;
        private Integer costSeconds;
    }

    /** 作答明细 */
    @Data
    @TableName("t_exam_answer")
    public static class ExamAnswer {
        @TableId(type = IdType.AUTO)
        private Long id;
        private Long recordId;
        private Long questionId;
        private String answerText;
        private Integer isCorrect;
        private Integer score;
    }

    /** 错题本 */
    @Data
    @TableName("t_wrong_book")
    public static class WrongBook {
        @TableId(type = IdType.AUTO)
        private Long id;
        private Long userId;
        private Long questionId;
        private Integer wrongTimes;
        private LocalDateTime lastWrongAt;
    }

    /** 每日练习（系统按日自动随机组卷） */
    @Data
    @TableName("t_daily_practice")
    public static class DailyPractice {
        @TableId(type = IdType.AUTO)
        private Long id;
        private LocalDate practiceDate;
        private String title;
        private Long paperId;
        private Long examId;
        private Integer questionCount;
        private Integer totalScore;
        private Integer status;
        private LocalDateTime createdAt;
    }

    /** 节假日 / 调休工作日 */
    @Data
    @TableName("t_holiday")
    public static class Holiday {
        @TableId(type = IdType.AUTO)
        private Long id;
        private LocalDate holidayDate;
        private String holidayName;
        /** 1=节假日（不练习）2=调休上班（需练习） */
        private Integer dayType;
        private String remark;
        private LocalDateTime createdAt;
    }

    /** 周考组卷配置 */
    @Data
    @TableName("t_weekly_config")
    public static class WeeklyConfig {
        @TableId(type = IdType.AUTO)
        private Long id;
        private Long categoryId;
        private Integer questionCount;
        private Integer sortNo;
        private LocalDateTime createdAt;
    }
}
