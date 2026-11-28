-- ============================================================
-- 六大专业题库演示题目（可在 db/init.sql 之后执行）
-- 分类不存在时自动创建，题目全部为本系统自编内容
-- ============================================================
USE ks1_exam;

INSERT INTO t_category (category_name, sort_no, remark)
SELECT '高压作业证题库', 1, '高压电气作业取证考点' FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM t_category WHERE category_name = '高压作业证题库');
INSERT INTO t_category (category_name, sort_no, remark)
SELECT '低压作业证题库', 2, '低压电气作业取证考点' FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM t_category WHERE category_name = '低压作业证题库');
INSERT INTO t_category (category_name, sort_no, remark)
SELECT '安全生产通用题库', 3, '安全生产法律法规与通用常识' FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM t_category WHERE category_name = '安全生产通用题库');
INSERT INTO t_category (category_name, sort_no, remark)
SELECT '省调度证题库', 4, '电网调度规程与指令执行' FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM t_category WHERE category_name = '省调度证题库');
INSERT INTO t_category (category_name, sort_no, remark)
SELECT '登高作业证题库', 5, '高处作业与防坠落' FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM t_category WHERE category_name = '登高作业证题库');
INSERT INTO t_category (category_name, sort_no, remark)
SELECT '两个细则考核事项题库', 6, '并网运行管理与辅助服务考核' FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM t_category WHERE category_name = '两个细则考核事项题库');

SET @c1 = (SELECT id FROM t_category WHERE category_name = '高压作业证题库' ORDER BY id LIMIT 1);
SET @c2 = (SELECT id FROM t_category WHERE category_name = '低压作业证题库' ORDER BY id LIMIT 1);
SET @c3 = (SELECT id FROM t_category WHERE category_name = '安全生产通用题库' ORDER BY id LIMIT 1);
SET @c4 = (SELECT id FROM t_category WHERE category_name = '省调度证题库' ORDER BY id LIMIT 1);
SET @c5 = (SELECT id FROM t_category WHERE category_name = '登高作业证题库' ORDER BY id LIMIT 1);
SET @c6 = (SELECT id FROM t_category WHERE category_name = '两个细则考核事项题库' ORDER BY id LIMIT 1);

-- ---------------- 高压作业证 ----------------
INSERT INTO t_question (category_id, qu_type, content, analysis) VALUES
(@c1, 1, '高压设备停电检修时，必须先完成哪些安全措施？', '必须验电、挂接地线、悬挂标示牌并装设遮栏，确认无电后方可作业。');
SET @q = LAST_INSERT_ID();
INSERT INTO t_option (question_id, option_text, is_right, sort_no) VALUES
(@q, '验电、挂接地线、悬挂标示牌', 1, 1),
(@q, '直接开始检修', 0, 2),
(@q, '只挂标示牌即可', 0, 3),
(@q, '通知同事后即可', 0, 4);

INSERT INTO t_question (category_id, qu_type, content, analysis) VALUES
(@c1, 3, '高压断路器可以带负荷拉闸。', '严禁带负荷拉合高压断路器，必须先断开负荷侧开关。');
SET @q = LAST_INSERT_ID();
INSERT INTO t_option (question_id, option_text, is_right, sort_no) VALUES
(@q, '正确', 0, 1),
(@q, '错误', 1, 2);

INSERT INTO t_question (category_id, qu_type, content, analysis) VALUES
(@c1, 2, '以下哪些属于高压作业安全用具？', '绝缘手套、绝缘靴、验电器、接地线等均属于高压作业必备安全用具。');
SET @q = LAST_INSERT_ID();
INSERT INTO t_option (question_id, option_text, is_right, sort_no) VALUES
(@q, '绝缘手套', 1, 1),
(@q, '绝缘靴', 1, 2),
(@q, '验电器', 1, 3),
(@q, '普通棉纱手套', 0, 4);

-- ---------------- 低压作业证 ----------------
INSERT INTO t_question (category_id, qu_type, content, analysis) VALUES
(@c2, 1, '低压配电柜操作时应使用什么工具？', '应使用绝缘工具，并穿戴绝缘防护用品。');
SET @q = LAST_INSERT_ID();
INSERT INTO t_option (question_id, option_text, is_right, sort_no) VALUES
(@q, '绝缘工具', 1, 1),
(@q, '普通扳手', 0, 2),
(@q, '金属镊子', 0, 3),
(@q, '湿毛巾', 0, 4);

INSERT INTO t_question (category_id, qu_type, content, analysis) VALUES
(@c2, 3, '低压线路检修可以不切断电源。', '低压线路检修也必须切断电源并验电确认无电后方可作业。');
SET @q = LAST_INSERT_ID();
INSERT INTO t_option (question_id, option_text, is_right, sort_no) VALUES
(@q, '正确', 0, 1),
(@q, '错误', 1, 2);

INSERT INTO t_question (category_id, qu_type, content, analysis) VALUES
(@c2, 2, '以下哪些情况需要办理低压工作票？', '带电作业、邻近带电设备作业、复杂接线改动等均需办理工作票。');
SET @q = LAST_INSERT_ID();
INSERT INTO t_option (question_id, option_text, is_right, sort_no) VALUES
(@q, '带电作业', 1, 1),
(@q, '邻近带电设备作业', 1, 2),
(@q, '简单更换灯泡', 0, 3),
(@q, '复杂接线改动', 1, 4);

-- ---------------- 安全生产通用 ----------------
INSERT INTO t_question (category_id, qu_type, content, analysis) VALUES
(@c3, 1, '进入施工现场必须佩戴什么？', '进入施工现场必须正确佩戴安全帽，这是基本安全要求。');
SET @q = LAST_INSERT_ID();
INSERT INTO t_option (question_id, option_text, is_right, sort_no) VALUES
(@q, '安全帽', 1, 1),
(@q, '手套', 0, 2),
(@q, '墨镜', 0, 3),
(@q, '耳机', 0, 4);

INSERT INTO t_question (category_id, qu_type, content, analysis) VALUES
(@c3, 3, '发现火情后应先报警再组织扑救。', '发现火情应第一时间报警，并在确保自身安全的前提下组织初期扑救。');
SET @q = LAST_INSERT_ID();
INSERT INTO t_option (question_id, option_text, is_right, sort_no) VALUES
(@q, '正确', 1, 1),
(@q, '错误', 0, 2);

INSERT INTO t_question (category_id, qu_type, content, analysis) VALUES
(@c3, 2, '以下哪些属于特种作业人员？', '电工、焊工、架子工、起重机械操作工等属于特种作业人员，需持证上岗。');
SET @q = LAST_INSERT_ID();
INSERT INTO t_option (question_id, option_text, is_right, sort_no) VALUES
(@q, '电工', 1, 1),
(@q, '焊工', 1, 2),
(@q, '架子工', 1, 3),
(@q, '普通文员', 0, 4);

-- ---------------- 省调度证 ----------------
INSERT INTO t_question (category_id, qu_type, content, analysis) VALUES
(@c4, 1, '省调调度指令的执行原则是什么？', '调度指令必须严格执行，如有异议应先执行后汇报。');
SET @q = LAST_INSERT_ID();
INSERT INTO t_option (question_id, option_text, is_right, sort_no) VALUES
(@q, '严格执行', 1, 1),
(@q, '可以拒绝', 0, 2),
(@q, '视情况执行', 0, 3),
(@q, '下班后再执行', 0, 4);

INSERT INTO t_question (category_id, qu_type, content, analysis) VALUES
(@c4, 3, '未经调度许可可以擅自操作电网设备。', '严禁未经调度许可擅自操作电网设备，必须严格执行调度规程。');
SET @q = LAST_INSERT_ID();
INSERT INTO t_option (question_id, option_text, is_right, sort_no) VALUES
(@q, '正确', 0, 1),
(@q, '错误', 1, 2);

INSERT INTO t_question (category_id, qu_type, content, analysis) VALUES
(@c4, 2, '以下哪些属于调度管辖范围？', '发电厂出力调整、线路停送电、变压器分接头调整等均属调度管辖。');
SET @q = LAST_INSERT_ID();
INSERT INTO t_option (question_id, option_text, is_right, sort_no) VALUES
(@q, '发电厂出力调整', 1, 1),
(@q, '线路停送电', 1, 2),
(@q, '用户内部用电', 0, 3),
(@q, '变压器分接头调整', 1, 4);

-- ---------------- 登高作业证 ----------------
INSERT INTO t_question (category_id, qu_type, content, analysis) VALUES
(@c5, 1, '登高作业前必须检查什么？', '必须检查梯子、脚手架、安全带等登高工具是否完好可靠。');
SET @q = LAST_INSERT_ID();
INSERT INTO t_option (question_id, option_text, is_right, sort_no) VALUES
(@q, '登高工具是否完好', 1, 1),
(@q, '同事是否在场', 0, 2),
(@q, '当天工作量', 0, 3),
(@q, '工具颜色', 0, 4);

INSERT INTO t_question (category_id, qu_type, content, analysis) VALUES
(@c5, 3, '六级以上大风、雷雨、大雾天气可以进行露天登高作业。', '恶劣天气严禁露天登高作业，防止高处坠落和触电风险。');
SET @q = LAST_INSERT_ID();
INSERT INTO t_option (question_id, option_text, is_right, sort_no) VALUES
(@q, '正确', 0, 1),
(@q, '错误', 1, 2);

INSERT INTO t_question (category_id, qu_type, content, analysis) VALUES
(@c5, 2, '以下哪些属于登高作业防护措施？', '设置防护栏杆、挂设安全网、佩戴安全带、专人监护等均属防护措施。');
SET @q = LAST_INSERT_ID();
INSERT INTO t_option (question_id, option_text, is_right, sort_no) VALUES
(@q, '设置防护栏杆', 1, 1),
(@q, '挂设安全网', 1, 2),
(@q, '佩戴安全带', 1, 3),
(@q, '穿普通拖鞋', 0, 4);

-- ---------------- 两个细则 ----------------
INSERT INTO t_question (category_id, qu_type, content, analysis) VALUES
(@c6, 1, '"两个细则"考核主要针对什么？', '主要针对发电厂并网运行管理和辅助服务补偿进行考核。');
SET @q = LAST_INSERT_ID();
INSERT INTO t_option (question_id, option_text, is_right, sort_no) VALUES
(@q, '并网运行管理', 1, 1),
(@q, '员工考勤', 0, 2),
(@q, '办公用品采购', 0, 3),
(@q, '食堂管理', 0, 4);

INSERT INTO t_question (category_id, qu_type, content, analysis) VALUES
(@c6, 3, '未经调度批准，发电机组不得擅自退出 AGC 等辅助服务功能。', '擅自退出辅助服务将被考核，必须经调度批准后执行。');
SET @q = LAST_INSERT_ID();
INSERT INTO t_option (question_id, option_text, is_right, sort_no) VALUES
(@q, '正确', 1, 1),
(@q, '错误', 0, 2);

INSERT INTO t_question (category_id, qu_type, content, analysis) VALUES
(@c6, 2, '以下哪些属于辅助服务补偿范围？', '调频、备用、黑启动、无功调节等均属于辅助服务补偿范围。');
SET @q = LAST_INSERT_ID();
INSERT INTO t_option (question_id, option_text, is_right, sort_no) VALUES
(@q, '调频', 1, 1),
(@q, '备用', 1, 2),
(@q, '黑启动', 1, 3),
(@q, '日常巡检', 0, 4);
