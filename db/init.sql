-- ============================================================
-- 考试1号 数据库初始化脚本（自研表结构，与其它开源项目无关）
-- 数据库：ks1_exam   字符集：utf8mb4
-- ============================================================
CREATE DATABASE IF NOT EXISTS ks1_exam DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci;
USE ks1_exam;

DROP TABLE IF EXISTS t_exam_answer;
DROP TABLE IF EXISTS t_practice_progress;
DROP TABLE IF EXISTS t_favorite;
DROP TABLE IF EXISTS t_operation_log;
DROP TABLE IF EXISTS t_notice;
DROP TABLE IF EXISTS t_system_config;
DROP TABLE IF EXISTS t_weekly_config;
DROP TABLE IF EXISTS t_wrong_book;
DROP TABLE IF EXISTS t_daily_practice;
DROP TABLE IF EXISTS t_holiday;
DROP TABLE IF EXISTS t_exam_record;
DROP TABLE IF EXISTS t_exam;
DROP TABLE IF EXISTS t_paper_question;
DROP TABLE IF EXISTS t_paper;
DROP TABLE IF EXISTS t_option;
DROP TABLE IF EXISTS t_question;
DROP TABLE IF EXISTS t_category;
DROP TABLE IF EXISTS t_user;
DROP TABLE IF EXISTS t_dept;

-- 部门
CREATE TABLE t_dept (
    id         BIGINT      NOT NULL AUTO_INCREMENT COMMENT '主键',
    dept_name  VARCHAR(64) NOT NULL COMMENT '部门名称',
    parent_id  BIGINT      NOT NULL DEFAULT 0 COMMENT '上级部门，0为根',
    sort_no    INT         NOT NULL DEFAULT 0 COMMENT '排序号',
    created_at DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id)
) ENGINE = InnoDB COMMENT ='部门';

-- 用户
CREATE TABLE t_user (
    id            BIGINT       NOT NULL AUTO_INCREMENT COMMENT '主键',
    username      VARCHAR(50)  NOT NULL COMMENT '登录账号',
    password_hash VARCHAR(100) NOT NULL COMMENT 'BCrypt 密码散列（微信用户为随机值）',
    phone         VARCHAR(20)  NULL COMMENT '手机号（微信授权登录依据，可指定超管）',
    openid        VARCHAR(64)  NULL COMMENT '微信 openid',
    real_name     VARCHAR(50)  NOT NULL COMMENT '姓名',
    dept_id       BIGINT       NULL COMMENT '所属部门',
    role_code     VARCHAR(20)  NOT NULL DEFAULT 'EMPLOYEE' COMMENT 'SUPER_ADMIN=超级管理员(系统初始化), ADMIN=管理员, EMPLOYEE=普通员工',
    enabled       TINYINT      NOT NULL DEFAULT 1 COMMENT '1启用 0停用',
    created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uk_user_username (username),
    UNIQUE KEY uk_user_phone (phone),
    UNIQUE KEY uk_user_openid (openid)
) ENGINE = InnoDB COMMENT ='用户';

-- 题库分类
CREATE TABLE t_category (
    id            BIGINT      NOT NULL AUTO_INCREMENT COMMENT '主键',
    category_name VARCHAR(64) NOT NULL COMMENT '分类名称',
    sort_no       INT         NOT NULL DEFAULT 0 COMMENT '排序号',
    remark        VARCHAR(255) NULL COMMENT '备注',
    created_at    DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id)
) ENGINE = InnoDB COMMENT ='题库分类';

-- 题目
CREATE TABLE t_question (
    id          BIGINT   NOT NULL AUTO_INCREMENT COMMENT '主键',
    category_id BIGINT   NOT NULL COMMENT '所属分类',
    qu_type     TINYINT  NOT NULL COMMENT '1单选 2多选 3判断',
    content     TEXT     NOT NULL COMMENT '题干',
    analysis    TEXT     NULL COMMENT '解析',
    difficulty  TINYINT  NOT NULL DEFAULT 2 COMMENT '难度：1简单 2中等 3困难',
    tags        VARCHAR(200) NULL COMMENT '考点标签，多个用逗号分隔',
    created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_question_category (category_id)
) ENGINE = InnoDB COMMENT ='题目';

-- 选项（判断题只存两个选项：正确/错误）
CREATE TABLE t_option (
    id          BIGINT       NOT NULL AUTO_INCREMENT COMMENT '主键',
    question_id BIGINT       NOT NULL COMMENT '所属题目',
    option_text VARCHAR(500) NOT NULL COMMENT '选项内容',
    is_right    TINYINT      NOT NULL DEFAULT 0 COMMENT '1正确 0错误',
    sort_no     INT          NOT NULL DEFAULT 0 COMMENT '显示顺序',
    PRIMARY KEY (id),
    KEY idx_option_question (question_id)
) ENGINE = InnoDB COMMENT ='题目选项';

-- 试卷
CREATE TABLE t_paper (
    id             BIGINT       NOT NULL AUTO_INCREMENT COMMENT '主键',
    title          VARCHAR(100) NOT NULL COMMENT '试卷名称',
    description    VARCHAR(500) NULL COMMENT '说明',
    question_count INT          NOT NULL DEFAULT 0 COMMENT '题目数量',
    total_score    INT          NOT NULL DEFAULT 0 COMMENT '总分',
    status         TINYINT      NOT NULL DEFAULT 0 COMMENT '0草稿 1已发布',
    created_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id)
) ENGINE = InnoDB COMMENT ='试卷';

-- 试卷题目
CREATE TABLE t_paper_question (
    id          BIGINT NOT NULL AUTO_INCREMENT COMMENT '主键',
    paper_id    BIGINT NOT NULL COMMENT '试卷',
    question_id BIGINT NOT NULL COMMENT '题目',
    score       INT    NOT NULL DEFAULT 1 COMMENT '本题分值',
    sort_no     INT    NOT NULL DEFAULT 0 COMMENT '题目顺序',
    PRIMARY KEY (id),
    KEY idx_pq_paper (paper_id)
) ENGINE = InnoDB COMMENT ='试卷题目';

-- 考试
CREATE TABLE t_exam (
    id               BIGINT       NOT NULL AUTO_INCREMENT COMMENT '主键',
    paper_id         BIGINT       NOT NULL COMMENT '使用试卷',
    title            VARCHAR(100) NOT NULL COMMENT '考试名称',
    start_at         DATETIME     NOT NULL COMMENT '开始时间',
    end_at           DATETIME     NOT NULL COMMENT '结束时间',
    duration_minutes INT          NOT NULL DEFAULT 60 COMMENT '答题时长(分钟)',
    pass_score       INT          NOT NULL DEFAULT 60 COMMENT '及格分',
    max_attempts     INT          NOT NULL DEFAULT 1 COMMENT '允许作答次数',
    published        TINYINT      NOT NULL DEFAULT 0 COMMENT '1已发布',
    daily_flag       TINYINT      NOT NULL DEFAULT 0 COMMENT '1每日练习自动生成',
    weekly_flag      TINYINT      NOT NULL DEFAULT 0 COMMENT '1周考自动生成',
    created_at       DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id)
) ENGINE = InnoDB COMMENT ='考试';

-- 考试记录
CREATE TABLE t_exam_record (
    id           BIGINT   NOT NULL AUTO_INCREMENT COMMENT '主键',
    exam_id      BIGINT   NOT NULL COMMENT '考试',
    paper_id     BIGINT   NOT NULL COMMENT '试卷',
    user_id      BIGINT   NOT NULL COMMENT '考生',
    attempt_no   INT      NOT NULL DEFAULT 1 COMMENT '第几次作答',
    status       TINYINT  NOT NULL DEFAULT 0 COMMENT '0进行中 1已交卷',
    score        INT      NOT NULL DEFAULT 0 COMMENT '得分',
    correct_count INT     NOT NULL DEFAULT 0 COMMENT '答对题数',
    total_count  INT      NOT NULL DEFAULT 0 COMMENT '总题数',
    started_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '开始答题时间',
    submitted_at DATETIME NULL COMMENT '交卷时间',
    cost_seconds INT      NOT NULL DEFAULT 0 COMMENT '用时(秒)',
    switch_count INT      NOT NULL DEFAULT 0 COMMENT '答题过程切屏次数',
    PRIMARY KEY (id),
    KEY idx_record_exam_user (exam_id, user_id)
) ENGINE = InnoDB COMMENT ='考试记录';

-- 作答明细
CREATE TABLE t_exam_answer (
    id          BIGINT        NOT NULL AUTO_INCREMENT COMMENT '主键',
    record_id   BIGINT        NOT NULL COMMENT '考试记录',
    question_id BIGINT        NOT NULL COMMENT '题目',
    answer_text VARCHAR(1000) NULL COMMENT '作答内容，多选以逗号分隔选项id',
    is_correct  TINYINT       NOT NULL DEFAULT 0 COMMENT '1正确',
    score       INT           NOT NULL DEFAULT 0 COMMENT '本题得分',
    PRIMARY KEY (id),
    KEY idx_answer_record (record_id)
) ENGINE = InnoDB COMMENT ='作答明细';

-- 错题本
CREATE TABLE t_wrong_book (
    id            BIGINT   NOT NULL AUTO_INCREMENT COMMENT '主键',
    user_id       BIGINT   NOT NULL COMMENT '用户',
    question_id   BIGINT   NOT NULL COMMENT '题目',
    wrong_times   INT      NOT NULL DEFAULT 1 COMMENT '答错次数',
    last_wrong_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '最近答错时间',
    PRIMARY KEY (id),
    UNIQUE KEY uk_wrong_user_question (user_id, question_id)
) ENGINE = InnoDB COMMENT ='错题本';

-- 每日练习（系统按日自动随机组卷）
CREATE TABLE t_daily_practice (
    id             BIGINT       NOT NULL AUTO_INCREMENT COMMENT '主键',
    practice_date  DATE         NOT NULL COMMENT '练习日期',
    title          VARCHAR(100) NOT NULL COMMENT '练习标题',
    paper_id       BIGINT       NOT NULL COMMENT '试卷',
    exam_id        BIGINT       NOT NULL COMMENT '考试',
    question_count INT          NOT NULL DEFAULT 0 COMMENT '题目数',
    total_score    INT          NOT NULL DEFAULT 0 COMMENT '总分',
    status         TINYINT      NOT NULL DEFAULT 1 COMMENT '1有效',
    created_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uk_daily_practice_date (practice_date),
    KEY idx_daily_practice_exam (exam_id)
) ENGINE = InnoDB COMMENT ='每日练习';

-- 节假日（1节假日不练习，2调休上班必须练习）
CREATE TABLE t_holiday (
    id           BIGINT      NOT NULL AUTO_INCREMENT COMMENT '主键',
    holiday_date DATE        NOT NULL COMMENT '日期',
    holiday_name VARCHAR(64) NULL COMMENT '名称',
    day_type     TINYINT     NOT NULL DEFAULT 1 COMMENT '1节假日 2调休上班',
    remark       VARCHAR(255) NULL COMMENT '备注',
    created_at   DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uk_holiday_date (holiday_date)
) ENGINE = InnoDB COMMENT ='节假日';

-- 周考配置（六大题库组卷比例）
CREATE TABLE t_weekly_config (
    id             BIGINT       NOT NULL AUTO_INCREMENT COMMENT '主键',
    category_id    BIGINT       NOT NULL COMMENT '题库分类',
    question_count INT          NOT NULL DEFAULT 0 COMMENT '该分类抽取题数',
    sort_no        INT          NOT NULL DEFAULT 0 COMMENT '排序',
    created_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uk_weekly_category (category_id)
) ENGINE = InnoDB COMMENT ='周考组卷配置';

-- 收藏夹
CREATE TABLE t_favorite (
    id          BIGINT   NOT NULL AUTO_INCREMENT COMMENT '主键',
    user_id     BIGINT   NOT NULL COMMENT '用户',
    question_id BIGINT   NOT NULL COMMENT '题目',
    created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uk_favorite_user_question (user_id, question_id)
) ENGINE = InnoDB COMMENT ='收藏夹';

-- 刷题进度（按用户 + 练习标识保存，换设备续刷）
CREATE TABLE t_practice_progress (
    id               BIGINT       NOT NULL AUTO_INCREMENT COMMENT '主键',
    user_id          BIGINT       NOT NULL COMMENT '用户',
    drill_key        VARCHAR(128) NOT NULL COMMENT '练习标识：topic:分类ID / wrong / favorite / selection:xxx',
    category_id      BIGINT       NULL COMMENT '题库分类',
    question_ids     TEXT         NULL COMMENT '本轮题目顺序（逗号分隔）',
    answers          MEDIUMTEXT   NULL COMMENT '作答记录 JSON',
    cursor_index     INT          NOT NULL DEFAULT 0 COMMENT '当前题号（从0开始）',
    last_question_id BIGINT       NULL COMMENT '最近作答题目ID',
    round            INT          NOT NULL DEFAULT 1 COMMENT '练习轮次',
    updated_at       DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uk_progress_user_drill (user_id, drill_key)
) ENGINE = InnoDB COMMENT ='刷题进度';

-- 规则配置（覆盖 application.yml 默认值）
CREATE TABLE t_system_config (
    config_key   VARCHAR(64)  NOT NULL COMMENT '配置键',
    config_value VARCHAR(255) NULL COMMENT '配置值',
    remark       VARCHAR(255) NULL COMMENT '说明',
    updated_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (config_key)
) ENGINE = InnoDB COMMENT ='规则配置';

-- 后台操作日志
CREATE TABLE t_operation_log (
    id         BIGINT       NOT NULL AUTO_INCREMENT COMMENT '主键',
    user_id    BIGINT       NULL COMMENT '操作人',
    user_name  VARCHAR(50)  NULL COMMENT '操作人姓名',
    action     VARCHAR(64)  NOT NULL COMMENT '操作类型',
    detail     VARCHAR(500) NULL COMMENT '操作详情',
    created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_operation_log_created (created_at)
) ENGINE = InnoDB COMMENT ='操作日志';

-- 通知公告
CREATE TABLE t_notice (
    id             BIGINT       NOT NULL AUTO_INCREMENT COMMENT '主键',
    title          VARCHAR(100) NOT NULL COMMENT '标题',
    content        TEXT         NOT NULL COMMENT '内容',
    publisher_id   BIGINT       NULL COMMENT '发布人',
    publisher_name VARCHAR(50)  NULL COMMENT '发布人姓名',
    status         TINYINT      NOT NULL DEFAULT 1 COMMENT '1已发布 0草稿',
    created_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_notice_status (status)
) ENGINE = InnoDB COMMENT ='通知公告';

-- ---------------- 基础数据 ----------------
INSERT INTO t_dept (dept_name, parent_id, sort_no) VALUES ('运维部', 0, 1), ('安全生产部', 0, 2);

INSERT INTO t_category (category_name, sort_no, remark) VALUES
('高压作业证题库', 1, '高压电气作业取证考点'),
('低压作业证题库', 2, '低压电气作业取证考点'),
('安全生产通用题库', 3, '安全生产法律法规与通用常识'),
('省调度证题库', 4, '电网调度规程与指令执行'),
('登高作业证题库', 5, '高处作业与防坠落'),
('两个细则考核事项题库', 6, '并网运行管理与辅助服务考核');

-- 演示题目（内容为本系统自编，不含第三方题库）
INSERT INTO t_question (category_id, qu_type, content, analysis) VALUES
(3, 1, '发现有人触电时，首先应当怎么做？', '救护前必须先脱离电源，避免施救者一同触电。');
SET @q1 = LAST_INSERT_ID();
INSERT INTO t_option (question_id, option_text, is_right, sort_no) VALUES
(@q1, '直接用手把人拉开', 0, 1),
(@q1, '立即切断电源或用绝缘物挑开电线', 1, 2),
(@q1, '先拍照留存再处理', 0, 3),
(@q1, '泼水降温', 0, 4);

INSERT INTO t_question (category_id, qu_type, content, analysis) VALUES
(5, 3, '高处作业时应当系好安全带，并做到高挂低用。', '安全带高挂低用可以减少坠落冲击距离。');
SET @q2 = LAST_INSERT_ID();
INSERT INTO t_option (question_id, option_text, is_right, sort_no) VALUES
(@q2, '正确', 1, 1),
(@q2, '错误', 0, 2);

INSERT INTO t_question (category_id, qu_type, content, analysis) VALUES
(3, 2, '使用灭火器时，下列做法正确的有哪些？', '应站在上风方向，对准火焰根部喷射，并保持安全距离。');
SET @q3 = LAST_INSERT_ID();
INSERT INTO t_option (question_id, option_text, is_right, sort_no) VALUES
(@q3, '站在上风方向', 1, 1),
(@q3, '对准火焰根部喷射', 1, 2),
(@q3, '站在下风方向', 0, 3),
(@q3, '尽量靠近火焰以节省药剂', 0, 4);
