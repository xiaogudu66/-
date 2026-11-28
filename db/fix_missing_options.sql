-- ============================================================
-- 修复“题目存在但选项丢失”的历史数据
-- 按题目 id + 选项序号补齐，可重复执行（已存在同序号选项则跳过）
-- 用法：mysql --default-character-set=utf8mb4 -uroot -p ks1_exam < db/fix_missing_options.sql
-- ============================================================
USE ks1_exam;

-- 1. 高压作业证题库
INSERT INTO t_option (question_id, option_text, is_right, sort_no) SELECT 19, '不可以', 1, 1 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM t_option WHERE question_id = 19 AND sort_no = 1);
INSERT INTO t_option (question_id, option_text, is_right, sort_no) SELECT 19, '可以', 0, 2 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM t_option WHERE question_id = 19 AND sort_no = 2);
INSERT INTO t_option (question_id, option_text, is_right, sort_no) SELECT 20, '绝缘手套', 1, 1 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM t_option WHERE question_id = 20 AND sort_no = 1);
INSERT INTO t_option (question_id, option_text, is_right, sort_no) SELECT 20, '绝缘靴', 1, 2 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM t_option WHERE question_id = 20 AND sort_no = 2);
INSERT INTO t_option (question_id, option_text, is_right, sort_no) SELECT 20, '验电器', 1, 3 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM t_option WHERE question_id = 20 AND sort_no = 3);
INSERT INTO t_option (question_id, option_text, is_right, sort_no) SELECT 20, '普通棉纱手套', 0, 4 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM t_option WHERE question_id = 20 AND sort_no = 4);

-- 2. 低压作业证题库
INSERT INTO t_option (question_id, option_text, is_right, sort_no) SELECT 21, '绝缘工具', 1, 1 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM t_option WHERE question_id = 21 AND sort_no = 1);
INSERT INTO t_option (question_id, option_text, is_right, sort_no) SELECT 21, '普通扳手', 0, 2 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM t_option WHERE question_id = 21 AND sort_no = 2);
INSERT INTO t_option (question_id, option_text, is_right, sort_no) SELECT 21, '金属镊子', 0, 3 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM t_option WHERE question_id = 21 AND sort_no = 3);
INSERT INTO t_option (question_id, option_text, is_right, sort_no) SELECT 21, '湿毛巾', 0, 4 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM t_option WHERE question_id = 21 AND sort_no = 4);
INSERT INTO t_option (question_id, option_text, is_right, sort_no) SELECT 22, '不可以', 1, 1 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM t_option WHERE question_id = 22 AND sort_no = 1);
INSERT INTO t_option (question_id, option_text, is_right, sort_no) SELECT 22, '可以', 0, 2 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM t_option WHERE question_id = 22 AND sort_no = 2);
INSERT INTO t_option (question_id, option_text, is_right, sort_no) SELECT 23, '带电作业', 1, 1 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM t_option WHERE question_id = 23 AND sort_no = 1);
INSERT INTO t_option (question_id, option_text, is_right, sort_no) SELECT 23, '邻近带电设备作业', 1, 2 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM t_option WHERE question_id = 23 AND sort_no = 2);
INSERT INTO t_option (question_id, option_text, is_right, sort_no) SELECT 23, '简单更换灯泡', 0, 3 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM t_option WHERE question_id = 23 AND sort_no = 3);
INSERT INTO t_option (question_id, option_text, is_right, sort_no) SELECT 23, '复杂接线改动', 1, 4 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM t_option WHERE question_id = 23 AND sort_no = 4);

-- 3. 安全生产通用题库
INSERT INTO t_option (question_id, option_text, is_right, sort_no) SELECT 24, '安全帽', 1, 1 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM t_option WHERE question_id = 24 AND sort_no = 1);
INSERT INTO t_option (question_id, option_text, is_right, sort_no) SELECT 24, '手套', 0, 2 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM t_option WHERE question_id = 24 AND sort_no = 2);
INSERT INTO t_option (question_id, option_text, is_right, sort_no) SELECT 24, '墨镜', 0, 3 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM t_option WHERE question_id = 24 AND sort_no = 3);
INSERT INTO t_option (question_id, option_text, is_right, sort_no) SELECT 24, '耳机', 0, 4 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM t_option WHERE question_id = 24 AND sort_no = 4);
INSERT INTO t_option (question_id, option_text, is_right, sort_no) SELECT 25, '必须', 1, 1 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM t_option WHERE question_id = 25 AND sort_no = 1);
INSERT INTO t_option (question_id, option_text, is_right, sort_no) SELECT 25, '不必', 0, 2 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM t_option WHERE question_id = 25 AND sort_no = 2);
INSERT INTO t_option (question_id, option_text, is_right, sort_no) SELECT 26, '电工', 1, 1 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM t_option WHERE question_id = 26 AND sort_no = 1);
INSERT INTO t_option (question_id, option_text, is_right, sort_no) SELECT 26, '焊工', 1, 2 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM t_option WHERE question_id = 26 AND sort_no = 2);
INSERT INTO t_option (question_id, option_text, is_right, sort_no) SELECT 26, '架子工', 1, 3 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM t_option WHERE question_id = 26 AND sort_no = 3);
INSERT INTO t_option (question_id, option_text, is_right, sort_no) SELECT 26, '普通文员', 0, 4 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM t_option WHERE question_id = 26 AND sort_no = 4);

-- 4. 省调度证题库
INSERT INTO t_option (question_id, option_text, is_right, sort_no) SELECT 27, '严格执行', 1, 1 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM t_option WHERE question_id = 27 AND sort_no = 1);
INSERT INTO t_option (question_id, option_text, is_right, sort_no) SELECT 27, '可以拒绝', 0, 2 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM t_option WHERE question_id = 27 AND sort_no = 2);
INSERT INTO t_option (question_id, option_text, is_right, sort_no) SELECT 27, '视情况执行', 0, 3 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM t_option WHERE question_id = 27 AND sort_no = 3);
INSERT INTO t_option (question_id, option_text, is_right, sort_no) SELECT 27, '下班后再执行', 0, 4 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM t_option WHERE question_id = 27 AND sort_no = 4);
INSERT INTO t_option (question_id, option_text, is_right, sort_no) SELECT 28, '不可以', 1, 1 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM t_option WHERE question_id = 28 AND sort_no = 1);
INSERT INTO t_option (question_id, option_text, is_right, sort_no) SELECT 28, '可以', 0, 2 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM t_option WHERE question_id = 28 AND sort_no = 2);
INSERT INTO t_option (question_id, option_text, is_right, sort_no) SELECT 29, '发电厂出力调整', 1, 1 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM t_option WHERE question_id = 29 AND sort_no = 1);
INSERT INTO t_option (question_id, option_text, is_right, sort_no) SELECT 29, '线路停送电', 1, 2 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM t_option WHERE question_id = 29 AND sort_no = 2);
INSERT INTO t_option (question_id, option_text, is_right, sort_no) SELECT 29, '用户内部用电', 0, 3 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM t_option WHERE question_id = 29 AND sort_no = 3);
INSERT INTO t_option (question_id, option_text, is_right, sort_no) SELECT 29, '变压器分接头调整', 1, 4 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM t_option WHERE question_id = 29 AND sort_no = 4);

-- 5. 登高作业证题库
INSERT INTO t_option (question_id, option_text, is_right, sort_no) SELECT 30, '登高工具是否完好', 1, 1 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM t_option WHERE question_id = 30 AND sort_no = 1);
INSERT INTO t_option (question_id, option_text, is_right, sort_no) SELECT 30, '同事是否在场', 0, 2 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM t_option WHERE question_id = 30 AND sort_no = 2);
INSERT INTO t_option (question_id, option_text, is_right, sort_no) SELECT 30, '当天工作量', 0, 3 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM t_option WHERE question_id = 30 AND sort_no = 3);
INSERT INTO t_option (question_id, option_text, is_right, sort_no) SELECT 30, '工具颜色', 0, 4 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM t_option WHERE question_id = 30 AND sort_no = 4);
INSERT INTO t_option (question_id, option_text, is_right, sort_no) SELECT 31, '不可以', 1, 1 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM t_option WHERE question_id = 31 AND sort_no = 1);
INSERT INTO t_option (question_id, option_text, is_right, sort_no) SELECT 31, '可以', 0, 2 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM t_option WHERE question_id = 31 AND sort_no = 2);
INSERT INTO t_option (question_id, option_text, is_right, sort_no) SELECT 32, '设置防护栏杆', 1, 1 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM t_option WHERE question_id = 32 AND sort_no = 1);
INSERT INTO t_option (question_id, option_text, is_right, sort_no) SELECT 32, '挂设安全网', 1, 2 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM t_option WHERE question_id = 32 AND sort_no = 2);
INSERT INTO t_option (question_id, option_text, is_right, sort_no) SELECT 32, '佩戴安全带', 1, 3 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM t_option WHERE question_id = 32 AND sort_no = 3);
INSERT INTO t_option (question_id, option_text, is_right, sort_no) SELECT 32, '穿普通拖鞋', 0, 4 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM t_option WHERE question_id = 32 AND sort_no = 4);

-- 6. 两个细则考核事项题库
INSERT INTO t_option (question_id, option_text, is_right, sort_no) SELECT 33, '并网运行管理', 1, 1 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM t_option WHERE question_id = 33 AND sort_no = 1);
INSERT INTO t_option (question_id, option_text, is_right, sort_no) SELECT 33, '员工考勤', 0, 2 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM t_option WHERE question_id = 33 AND sort_no = 2);
INSERT INTO t_option (question_id, option_text, is_right, sort_no) SELECT 33, '办公用品采购', 0, 3 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM t_option WHERE question_id = 33 AND sort_no = 3);
INSERT INTO t_option (question_id, option_text, is_right, sort_no) SELECT 33, '食堂管理', 0, 4 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM t_option WHERE question_id = 33 AND sort_no = 4);
INSERT INTO t_option (question_id, option_text, is_right, sort_no) SELECT 34, '不可以', 1, 1 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM t_option WHERE question_id = 34 AND sort_no = 1);
INSERT INTO t_option (question_id, option_text, is_right, sort_no) SELECT 34, '可以', 0, 2 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM t_option WHERE question_id = 34 AND sort_no = 2);
INSERT INTO t_option (question_id, option_text, is_right, sort_no) SELECT 35, '调频', 1, 1 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM t_option WHERE question_id = 35 AND sort_no = 1);
INSERT INTO t_option (question_id, option_text, is_right, sort_no) SELECT 35, '备用', 1, 2 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM t_option WHERE question_id = 35 AND sort_no = 2);
INSERT INTO t_option (question_id, option_text, is_right, sort_no) SELECT 35, '黑启动', 1, 3 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM t_option WHERE question_id = 35 AND sort_no = 3);
INSERT INTO t_option (question_id, option_text, is_right, sort_no) SELECT 35, '日常巡检', 0, 4 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM t_option WHERE question_id = 35 AND sort_no = 4);
