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
        /** 难度：1简单 2中等 3困难 */
        private Integer difficulty;
        /** 考点标签，多个用逗号分隔 */
        private String tags;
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
        /** 答题过程中离开页面的次数（防作弊记录） */
        private Integer switchCount;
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

    /** 收藏题 */
    @Data
    @TableName("t_favorite")
    public static class Favorite {
        @TableId(type = IdType.AUTO)
        private Long id;
        private Long userId;
        private Long questionId;
        private LocalDateTime createdAt;
    }

    /** 刷题进度（按用户 + 练习标识保存，支持换设备续刷） */
    @Data
    @TableName("t_practice_progress")
    public static class PracticeProgress {
        @TableId(type = IdType.AUTO)
        private Long id;
        private Long userId;
        /** 练习标识：topic:分类ID / wrong / favorite / selection:xxx */
        private String drillKey;
        private Long categoryId;
        /** 本轮题目顺序（逗号分隔的题目ID） */
        private String questionIds;
        /** 作答记录 JSON：{"题目ID":{"chosen":["A"],"correct":true,"at":1700000000000}} */
        private String answers;
        /** 当前所在题号（从 0 开始） */
        private Integer cursorIndex;
        /** 最近作答题目ID，用于题目集合变化时定位 */
        private Long lastQuestionId;
        /** 练习轮次 */
        private Integer round;
        private LocalDateTime updatedAt;
    }

    /** 系统规则配置（键值对，覆盖 application.yml 中的默认值） */
    @Data
    @TableName("t_system_config")
    public static class SystemConfig {
        @TableId(type = IdType.INPUT)
        private String configKey;
        private String configValue;
        private String remark;
        private LocalDateTime updatedAt;
    }

    /** 后台操作日志 */
    @Data
    @TableName("t_operation_log")
    public static class OperationLog {
        @TableId(type = IdType.AUTO)
        private Long id;
        private Long userId;
        private String userName;
        private String action;
        private String detail;
        private LocalDateTime createdAt;
    }

    /** 通知公告 */
    @Data
    @TableName("t_notice")
    public static class Notice {
        @TableId(type = IdType.AUTO)
        private Long id;
        private String title;
        private String content;
        private Long publisherId;
        private String publisherName;
        /** 1已发布 0草稿 */
        private Integer status;
        private LocalDateTime createdAt;
    }
}
