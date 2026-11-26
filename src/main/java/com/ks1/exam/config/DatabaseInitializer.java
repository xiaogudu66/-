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
        };
    }
}
