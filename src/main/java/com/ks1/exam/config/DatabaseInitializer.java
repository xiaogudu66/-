package com.ks1.exam.config;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.SmartInitializingSingleton;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.core.JdbcTemplate;

/**
 * 启动时自动补齐每日练习相关表结构。
 * 老库升级无需手工执行 SQL，全新库仍建议执行 db/init.sql。
 * 使用 SmartInitializingSingleton 确保在任何 ApplicationRunner 之前完成建表。
 */
@Slf4j
@Configuration
public class DatabaseInitializer {

    @Bean
    public SmartInitializingSingleton initDailyPracticeSchema(JdbcTemplate jdbc) {
        return () -> {
            // 微信小程序：手机号 / openid 字段与唯一索引，老库自动升级
            try {
                Integer phoneCol = jdbc.queryForObject(
                        "SELECT COUNT(*) FROM information_schema.COLUMNS "
                                + "WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 't_user' "
                                + "AND COLUMN_NAME = 'phone'", Integer.class);
                if (phoneCol == null || phoneCol == 0) {
                    jdbc.execute("ALTER TABLE t_user ADD COLUMN phone VARCHAR(20) NULL COMMENT '手机号' AFTER password_hash");
                    log.info("已为 t_user 表补充 phone 字段");
                }
                Integer openidCol = jdbc.queryForObject(
                        "SELECT COUNT(*) FROM information_schema.COLUMNS "
                                + "WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 't_user' "
                                + "AND COLUMN_NAME = 'openid'", Integer.class);
                if (openidCol == null || openidCol == 0) {
                    jdbc.execute("ALTER TABLE t_user ADD COLUMN openid VARCHAR(64) NULL COMMENT '微信 openid' AFTER phone");
                    log.info("已为 t_user 表补充 openid 字段");
                }
            } catch (Exception e) {
                log.warn("自动补充 t_user 手机号/openid 字段失败：{}", e.getMessage());
            }
            try {
                Integer phoneIdx = jdbc.queryForObject(
                        "SELECT COUNT(*) FROM information_schema.STATISTICS "
                                + "WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 't_user' "
                                + "AND INDEX_NAME = 'uk_user_phone'", Integer.class);
                if (phoneIdx == null || phoneIdx == 0) {
                    jdbc.execute("ALTER TABLE t_user ADD UNIQUE KEY uk_user_phone (phone)");
                    log.info("已为 t_user.phone 建立唯一索引");
                }
            } catch (Exception e) {
                log.warn("t_user.phone 唯一索引创建失败（可能存在重复手机号）：{}", e.getMessage());
            }
            try {
                Integer openidIdx = jdbc.queryForObject(
                        "SELECT COUNT(*) FROM information_schema.STATISTICS "
                                + "WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 't_user' "
                                + "AND INDEX_NAME = 'uk_user_openid'", Integer.class);
                if (openidIdx == null || openidIdx == 0) {
                    jdbc.execute("ALTER TABLE t_user ADD UNIQUE KEY uk_user_openid (openid)");
                    log.info("已为 t_user.openid 建立唯一索引");
                }
            } catch (Exception e) {
                log.warn("t_user.openid 唯一索引创建失败：{}", e.getMessage());
            }

            try {
                jdbc.execute("CREATE TABLE IF NOT EXISTS t_daily_practice ("
                        + "id BIGINT NOT NULL AUTO_INCREMENT COMMENT '主键',"
                        + "practice_date DATE NOT NULL COMMENT '练习日期',"
                        + "title VARCHAR(100) NOT NULL COMMENT '练习标题',"
                        + "paper_id BIGINT NOT NULL COMMENT '试卷',"
                        + "exam_id BIGINT NOT NULL COMMENT '考试',"
                        + "question_count INT NOT NULL DEFAULT 0 COMMENT '题目数',"
                        + "total_score INT NOT NULL DEFAULT 0 COMMENT '总分',"
                        + "status TINYINT NOT NULL DEFAULT 1 COMMENT '1有效',"
                        + "created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,"
                        + "PRIMARY KEY (id),"
                        + "UNIQUE KEY uk_daily_practice_date (practice_date),"
                        + "KEY idx_daily_practice_exam (exam_id)"
                        + ") ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='每日练习'");
                jdbc.execute("CREATE TABLE IF NOT EXISTS t_holiday ("
                        + "id BIGINT NOT NULL AUTO_INCREMENT COMMENT '主键',"
                        + "holiday_date DATE NOT NULL COMMENT '日期',"
                        + "holiday_name VARCHAR(64) NULL COMMENT '名称',"
                        + "day_type TINYINT NOT NULL DEFAULT 1 COMMENT '1节假日 2调休上班',"
                        + "remark VARCHAR(255) NULL COMMENT '备注',"
                        + "created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,"
                        + "PRIMARY KEY (id),"
                        + "UNIQUE KEY uk_holiday_date (holiday_date)"
                        + ") ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='节假日'");
            } catch (Exception e) {
                log.warn("自动创建每日练习数据表失败：{}", e.getMessage());
            }

            // 收藏夹、规则配置、操作日志、公告、周考组卷配置
            try {
                jdbc.execute("CREATE TABLE IF NOT EXISTS t_favorite ("
                        + "id BIGINT NOT NULL AUTO_INCREMENT COMMENT '主键',"
                        + "user_id BIGINT NOT NULL COMMENT '用户',"
                        + "question_id BIGINT NOT NULL COMMENT '题目',"
                        + "created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,"
                        + "PRIMARY KEY (id),"
                        + "UNIQUE KEY uk_favorite_user_question (user_id, question_id)"
                        + ") ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='收藏夹'");
                jdbc.execute("CREATE TABLE IF NOT EXISTS t_system_config ("
                        + "config_key VARCHAR(64) NOT NULL COMMENT '配置键',"
                        + "config_value VARCHAR(255) NULL COMMENT '配置值',"
                        + "remark VARCHAR(255) NULL COMMENT '说明',"
                        + "updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,"
                        + "PRIMARY KEY (config_key)"
                        + ") ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='规则配置'");
                jdbc.execute("CREATE TABLE IF NOT EXISTS t_operation_log ("
                        + "id BIGINT NOT NULL AUTO_INCREMENT COMMENT '主键',"
                        + "user_id BIGINT NULL COMMENT '操作人',"
                        + "user_name VARCHAR(50) NULL COMMENT '操作人姓名',"
                        + "action VARCHAR(64) NOT NULL COMMENT '操作类型',"
                        + "detail VARCHAR(500) NULL COMMENT '操作详情',"
                        + "created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,"
                        + "PRIMARY KEY (id),"
                        + "KEY idx_operation_log_created (created_at)"
                        + ") ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='操作日志'");
                jdbc.execute("CREATE TABLE IF NOT EXISTS t_notice ("
                        + "id BIGINT NOT NULL AUTO_INCREMENT COMMENT '主键',"
                        + "title VARCHAR(100) NOT NULL COMMENT '标题',"
                        + "content TEXT NOT NULL COMMENT '内容',"
                        + "publisher_id BIGINT NULL COMMENT '发布人',"
                        + "publisher_name VARCHAR(50) NULL COMMENT '发布人姓名',"
                        + "status TINYINT NOT NULL DEFAULT 1 COMMENT '1已发布 0草稿',"
                        + "created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,"
                        + "PRIMARY KEY (id),"
                        + "KEY idx_notice_status (status)"
                        + ") ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='通知公告'");
                jdbc.execute("CREATE TABLE IF NOT EXISTS t_weekly_config ("
                        + "id BIGINT NOT NULL AUTO_INCREMENT COMMENT '主键',"
                        + "category_id BIGINT NOT NULL COMMENT '题库分类',"
                        + "question_count INT NOT NULL DEFAULT 0 COMMENT '该分类抽取题数',"
                        + "sort_no INT NOT NULL DEFAULT 0 COMMENT '排序',"
                        + "created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,"
                        + "PRIMARY KEY (id),"
                        + "UNIQUE KEY uk_weekly_category (category_id)"
                        + ") ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='周考组卷配置'");
                // 刷题进度：换设备续刷
                jdbc.execute("CREATE TABLE IF NOT EXISTS t_practice_progress ("
                        + "id BIGINT NOT NULL AUTO_INCREMENT COMMENT '主键',"
                        + "user_id BIGINT NOT NULL COMMENT '用户',"
                        + "drill_key VARCHAR(128) NOT NULL COMMENT '练习标识',"
                        + "category_id BIGINT NULL COMMENT '题库分类',"
                        + "question_ids TEXT NULL COMMENT '题目顺序（逗号分隔）',"
                        + "answers MEDIUMTEXT NULL COMMENT '作答记录 JSON',"
                        + "cursor_index INT NOT NULL DEFAULT 0 COMMENT '当前题号',"
                        + "last_question_id BIGINT NULL COMMENT '最近作答题目',"
                        + "round INT NOT NULL DEFAULT 1 COMMENT '练习轮次',"
                        + "updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,"
                        + "PRIMARY KEY (id),"
                        + "UNIQUE KEY uk_progress_user_drill (user_id, drill_key)"
                        + ") ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='刷题进度'");
            } catch (Exception e) {
                log.warn("自动创建收藏/规则/日志/公告数据表失败：{}", e.getMessage());
            }

            ensureColumn(jdbc, "t_exam_record", "switch_count",
                    "INT NOT NULL DEFAULT 0 COMMENT '答题过程切屏次数' AFTER cost_seconds");
            ensureColumn(jdbc, "t_question", "difficulty",
                    "TINYINT NOT NULL DEFAULT 2 COMMENT '难度：1简单 2中等 3困难' AFTER analysis");
            ensureColumn(jdbc, "t_question", "tags",
                    "VARCHAR(200) NULL COMMENT '考点标签' AFTER difficulty");

            try {
                Integer exists = jdbc.queryForObject(
                        "SELECT COUNT(*) FROM information_schema.COLUMNS "
                                + "WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 't_exam' "
                                + "AND COLUMN_NAME = 'daily_flag'", Integer.class);
                if (exists == null || exists == 0) {
                    jdbc.execute("ALTER TABLE t_exam ADD COLUMN daily_flag TINYINT NOT NULL DEFAULT 0 "
                            + "COMMENT '1每日练习' AFTER published");
                    log.info("已为 t_exam 表补充 daily_flag 字段");
                }
            } catch (Exception e) {
                log.warn("自动补充 t_exam.daily_flag 失败（可手工执行 db/init.sql 升级）：{}", e.getMessage());
            }

            ensureColumn(jdbc, "t_exam", "weekly_flag",
                    "TINYINT NOT NULL DEFAULT 0 COMMENT '1周考自动生成' AFTER daily_flag");

            ensureDefaultCategories(jdbc);
        };
    }

    /**
     * 确保六大专业题库分类存在。
     * 分类被误删后重启即可自动补齐，避免题库页出现“暂无分类”。
     */
    private void ensureDefaultCategories(JdbcTemplate jdbc) {
        String[][] defaults = {
                {"高压作业证题库", "1", "高压电气作业取证考点"},
                {"低压作业证题库", "2", "低压电气作业取证考点"},
                {"安全生产通用题库", "3", "安全生产法律法规与通用常识"},
                {"省调度证题库", "4", "电网调度规程与指令执行"},
                {"登高作业证题库", "5", "高处作业与防坠落"},
                {"两个细则考核事项题库", "6", "并网运行管理与辅助服务考核"}
        };
        try {
            for (String[] item : defaults) {
                String name = item[0];
                String shortName = name.replace("题库", "").replace("考核事项", "");
                Integer count = jdbc.queryForObject(
                        "SELECT COUNT(*) FROM t_category WHERE category_name = ? OR category_name = ? "
                                + "OR category_name LIKE CONCAT('%', ?, '%')",
                        Integer.class, name, shortName, shortName);
                if (count == null || count == 0) {
                    jdbc.update("INSERT INTO t_category (category_name, sort_no, remark) VALUES (?, ?, ?)",
                            name, Integer.parseInt(item[1]), item[2]);
                    log.info("已自动补齐题库分类：{}", name);
                }
            }
        } catch (Exception e) {
            log.warn("自动补齐六大题库分类失败：{}", e.getMessage());
        }
    }

    /** 老库自动补充字段（已存在则跳过） */
    private void ensureColumn(JdbcTemplate jdbc, String table, String column, String definition) {
        try {
            Integer count = jdbc.queryForObject(
                    "SELECT COUNT(*) FROM information_schema.COLUMNS "
                            + "WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?",
                    Integer.class, table, column);
            if (count == null || count == 0) {
                jdbc.execute("ALTER TABLE " + table + " ADD COLUMN " + column + " " + definition);
                log.info("已为 {} 表补充 {} 字段", table, column);
            }
        } catch (Exception e) {
            log.warn("补充 {}.{} 字段失败：{}", table, column, e.getMessage());
        }
    }
}
