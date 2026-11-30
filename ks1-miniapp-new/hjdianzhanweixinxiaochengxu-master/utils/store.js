// 数据访问层：成绩、错题、收藏、每日练习、周考、统计，全部来自后端接口。
// 页面保持同步读取（读内存缓存），进入页面时调用 sync 系列方法异步刷新。
// 本地保存刷题进度作为离线缓存，同时异步同步到后端（换设备登录可继续刷）。

const api = require('./api');
const remote = require('./remote');
const adapter = require('./adapter');

const KEY_DRILL = 'exam_drill_v1';
const KEY_DRILL_TOTAL = 'exam_drill_total_v1';
const KEY_PRACTICE = 'exam_practice_v1';
const KEY_NOTICE_READ = 'exam_notice_read_v1';

const cache = {
    stat: null,
    trend: null,
    records: [],
    wrong: [],
    favorites: [],
    daily: null,
    dailyHistory: [],
    exams: [],
    notices: [],
    categories: [],
};

function read(key, fallback) {
    try {
        const value = wx.getStorageSync(key);
        if (value === '' || value === undefined || value === null) return fallback;
        return value;
    } catch (error) {
        return fallback;
    }
}

function write(key, value) {
    try {
        wx.setStorageSync(key, value);
        return true;
    } catch (error) {
        return false;
    }
}

function timestamp(value) {
    if (!value) return 0;
    const time = Date.parse(String(value).replace(' ', 'T'));
    return isNaN(time) ? 0 : time;
}

// ---------- 个人资料 ----------
function getProfile() {
    const user = api.getUser() || {};
    return {
        nickname: user.realName || user.username || '考生',
        username: user.username || '',
        phone: user.phone || '',
        deptName: user.deptName || '',
        roleCode: user.roleCode || 'EMPLOYEE',
    };
}

function setNickname(nickname) {
    const clean = String(nickname || '').trim().slice(0, 20);
    return remote.updateProfile({ realName: clean || getProfile().nickname })
        .then(function (user) {
            api.setUser(user);
            return getProfile();
        });
}

function refreshUser() {
    return remote.me().then(function (user) {
        api.setUser(user);
        return getProfile();
    });
}

// ---------- 题目对象构造 ----------
function buildQuestion(row) {
    const options = adapter.mapOptions(row.options);
    const rightKeys = [];
    options.forEach(function (option) {
        if (option.isRight) rightKeys.push(option.key);
    });
    return {
        id: String(row.questionId),
        questionId: row.questionId,
        type: adapter.typeOf(row.quType),
        stem: row.content || '',
        topicLabel: row.categoryName || '综合考点',
        topic: row.categoryName || '',
        point: '',
        options: options,
        answer: rightKeys,
        explanation: row.analysis || '',
        score: 10,
    };
}

// ---------- 错题本 ----------
function toWrongEntry(row) {
    return {
        id: row.id,
        count: row.wrongTimes || 1,
        lastChosen: [],
        lastAt: timestamp(row.lastWrongAt),
        question: buildQuestion(row),
    };
}

function syncWrong() {
    return remote.wrongBook().then(function (rows) {
        cache.wrong = (rows || []).map(toWrongEntry);
        return cache.wrong;
    }).catch(function () {
        cache.wrong = [];
        return cache.wrong;
    });
}

function getWrongBook() {
    const book = {};
    cache.wrong.forEach(function (entry) {
        book[entry.question.id] = entry;
    });
    return book;
}

function getWrongList() {
    return cache.wrong;
}

function removeWrong(id) {
    return remote.removeWrong(id).then(function () {
        return syncWrong();
    });
}

function clearWrong() {
    const ids = cache.wrong.map(function (entry) { return entry.id; });
    return Promise.all(ids.map(function (id) {
        return remote.removeWrong(id).catch(function () { return null; });
    })).then(function () {
        return syncWrong();
    });
}

// 后端在判题、交卷时自动归集错题，这里只刷新本地缓存。
function syncWrongBook() {
    syncWrong();
    return getWrongBook();
}

// ---------- 收藏夹 ----------
function toFavoriteEntry(row) {
    return {
        id: row.id,
        at: timestamp(row.createdAt),
        question: buildQuestion(row),
    };
}

function syncFavorites() {
    return remote.favorites().then(function (rows) {
        cache.favorites = (rows || []).map(toFavoriteEntry);
        return cache.favorites;
    }).catch(function () {
        cache.favorites = [];
        return cache.favorites;
    });
}

function getFavoriteBook() {
    const book = {};
    cache.favorites.forEach(function (entry) {
        book[entry.question.id] = entry;
    });
    return book;
}

function getFavoriteList() {
    return cache.favorites;
}

function isFavorite(questionId) {
    const target = String(questionId);
    return cache.favorites.some(function (entry) {
        return String(entry.question.questionId || entry.question.id) === target;
    });
}

function toggleFavorite(question) {
    if (!question) return Promise.resolve(false);
    const questionId = question.questionId || Number(question.id);
    if (!questionId) return Promise.resolve(false);
    const nowFavorite = isFavorite(questionId);
    const action = nowFavorite ? remote.removeFavorite(questionId) : remote.addFavorite(questionId);
    return action.then(function () {
        return syncFavorites();
    }).then(function () {
        return !nowFavorite;
    });
}

function removeFavorite(questionId) {
    const id = Number(questionId);
    if (!id) return Promise.resolve();
    return remote.removeFavorite(id).then(function () {
        return syncFavorites();
    });
}

function clearFavorite() {
    const ids = cache.favorites.map(function (entry) {
        return entry.question.questionId || Number(entry.question.id);
    }).filter(function (id) { return !!id; });
    return Promise.all(ids.map(function (id) {
        return remote.removeFavorite(id).catch(function () { return null; });
    })).then(function () {
        return syncFavorites();
    });
}

// ---------- 成绩记录 ----------
function syncRecords() {
    return remote.records().then(function (rows) {
        cache.records = rows || [];
        return cache.records;
    }).catch(function () {
        cache.records = [];
        return cache.records;
    });
}

function getRecords() {
    return cache.records;
}

function addRecord() {
    // 交卷由后端写入成绩，这里保留空实现以兼容旧调用。
}

function getLeaderboard() {
    const list = cache.records.slice();
    list.sort(function (a, b) {
        if ((b.score || 0) !== (a.score || 0)) return (b.score || 0) - (a.score || 0);
        return (a.costSeconds || 0) - (b.costSeconds || 0);
    });
    return list.slice(0, 50).map(function (row, index) {
        return {
            id: row.id,
            rank: index + 1,
            nickname: row.userName || getProfile().nickname,
            paperTitle: row.examTitle || '考试',
            score: row.score || 0,
            scoreText: (row.score || 0) + ' 分 / ' + (row.totalScore || 0) + ' 分',
            isWeekly: (row.passScore || 0) >= 90,
            durationText: adapter.formatDuration(row.costSeconds || 0),
            dateText: String(row.submittedAt || '').replace('T', ' ').slice(0, 16) || '--',
        };
    });
}

// ---------- 每日练习 ----------
function syncDaily() {
    return Promise.all([
        remote.dailyToday().catch(function () { return null; }),
        remote.dailyHistory(30).catch(function () { return []; }),
    ]).then(function (result) {
        cache.daily = result[0];
        cache.dailyHistory = result[1] || [];
        return cache.daily;
    });
}

function getDailyInfo() {
    const daily = cache.daily;
    if (!daily) return null;
    return {
        id: daily.id,
        dateKey: String(daily.practiceDate || ''),
        title: daily.title || '',
        examId: daily.examId,
        questionCount: daily.questionCount || 0,
        totalScore: daily.totalScore || 0,
        minutes: daily.durationMinutes || 30,
        passScore: daily.passScore || 0,
        required: !!daily.requiredDay,
        completed: !!daily.completed,
        attemptCount: daily.attemptCount || 0,
        bestScore: daily.bestScore || 0,
        lastRecordId: daily.lastRecordId,
        status: daily.status || '',
    };
}

function getDailyStatus(dateKey) {
    const daily = getDailyInfo();
    if (!daily) return { done: false, score: 0, at: 0, recordId: '' };
    if (dateKey && daily.dateKey !== dateKey) return { done: false, score: 0, at: 0, recordId: '' };
    return {
        done: daily.completed,
        score: daily.bestScore || 0,
        at: 0,
        recordId: daily.lastRecordId || '',
    };
}

function getDailyStats() {
    const history = cache.dailyHistory || [];
    let totalDone = 0;
    history.forEach(function (item) {
        if (item.completed) totalDone += 1;
    });
    // 连续完成天数：从今天往前数连续已完成的天数
    const doneMap = {};
    history.forEach(function (item) {
        if (item.completed) doneMap[String(item.practiceDate || '')] = true;
    });
    let streak = 0;
    const today = new Date();
    for (let i = 0; i < 90; i += 1) {
        const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
        const key = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
        if (doneMap[key]) streak += 1;
        else if (i > 0) break;
    }
    return { totalDone: totalDone, streak: streak };
}

function pad(value) {
    const number = Number(value) || 0;
    return number < 10 ? '0' + number : String(number);
}

function getDailyMap() {
    const map = {};
    (cache.dailyHistory || []).forEach(function (item) {
        map[String(item.practiceDate || '')] = {
            done: !!item.completed,
            score: item.bestScore || 0,
            at: 0,
            recordId: item.lastRecordId || '',
        };
    });
    return map;
}

function markDailyDone() {
    syncDaily();
}

// ---------- 考试（含周考） ----------
function syncExams() {
    return remote.exams().then(function (rows) {
        cache.exams = rows || [];
        return cache.exams;
    }).catch(function () {
        cache.exams = [];
        return cache.exams;
    });
}

function getExams() {
    return cache.exams;
}

function findWeeklyExam(weekKey) {
    for (let i = 0; i < cache.exams.length; i += 1) {
        const exam = cache.exams[i];
        if (!exam.weeklyFlag) continue;
        const startDate = String(exam.startAt || '').slice(0, 10);
        if (!weekKey || startDate === weekKey) return exam;
    }
    return null;
}

function weeklyRecordsOf(examId) {
    return cache.records.filter(function (row) {
        return row.examId === examId && row.status === 1;
    }).sort(function (a, b) { return a.id - b.id; });
}

function canRetake(weekKey) {
    const exam = findWeeklyExam(weekKey);
    if (!exam) return false;
    const rows = weeklyRecordsOf(exam.id);
    if (rows.length === 0) return false;
    const first = rows[0];
    if ((first.score || 0) >= (exam.passScore || 90)) return false;
    return rows.length < (exam.maxAttempts || 2);
}

function getWeeklyStatus(weekKey) {
    const exam = findWeeklyExam(weekKey);
    if (!exam) {
        return {
            weekKey: weekKey, first: null, retake: null, retakeUsed: false,
            status: 'not_taken', statusText: '本周尚未生成周考试卷', statusTag: '未开放',
            canRetake: false, canStart: false, examId: null,
        };
    }
    const rows = weeklyRecordsOf(exam.id);
    const first = rows[0] ? { score: rows[0].score || 0, recordId: rows[0].id } : null;
    const retake = rows[1] ? { score: rows[1].score || 0, recordId: rows[1].id } : null;
    const passScore = exam.passScore || 90;
    let status = 'not_taken';
    let statusText = '本周尚未参加考核';
    let statusTag = '未考';
    if (first) {
        if ((first.score || 0) >= passScore) {
            status = 'passed';
            statusText = '首次考核合格 · ' + first.score + ' 分';
            statusTag = '合格';
        } else if (retake) {
            const pass = (retake.score || 0) >= passScore;
            status = pass ? 'retake_passed' : 'retake_failed';
            statusText = pass
                ? '补考合格 · ' + retake.score + ' 分'
                : '补考仍不合格（' + retake.score + ' 分），已按相关制度记录';
            statusTag = pass ? '补考合格' : '不合格';
        } else {
            const can = rows.length < (exam.maxAttempts || 2);
            status = 'need_retake';
            statusText = can
                ? '首次不合格（' + first.score + ' 分），当日还有 1 次补考机会'
                : '首次不合格（' + first.score + ' 分），已按相关制度记录';
            statusTag = can ? '待补考' : '不合格';
        }
    }
    return {
        weekKey: weekKey,
        examId: exam.id,
        first: first,
        retake: retake,
        retakeUsed: !!retake,
        status: status,
        statusText: statusText,
        statusTag: statusTag,
        canRetake: canRetake(weekKey),
        canStart: !first,
        passScore: passScore,
        maxAttempts: exam.maxAttempts || 2,
        durationMinutes: exam.durationMinutes || 45,
        questionCount: exam.questionCount || 0,
        totalScore: exam.totalScore || 100,
        startAt: exam.startAt,
        endAt: exam.endAt,
    };
}

// 历史周考：从成绩记录里按「周考」标题聚合
function getWeeklyHistory() {
    const groups = {};
    cache.records.forEach(function (row) {
        const title = row.examTitle || '';
        if (title.indexOf('周考') < 0) return;
        const key = String(row.examId);
        if (!groups[key]) {
            groups[key] = { examId: row.examId, examTitle: title, rows: [] };
        }
        groups[key].rows.push(row);
    });
    return Object.keys(groups).map(function (key) {
        const group = groups[key];
        group.rows.sort(function (a, b) { return a.id - b.id; });
        const first = group.rows[0];
        const retake = group.rows[1];
        const passScore = first.passScore || 90;
        const passed = (first.score || 0) >= passScore || (retake && (retake.score || 0) >= passScore);
        return {
            examId: group.examId,
            weekKey: String(first.submittedAt || '').slice(0, 10),
            weekText: group.examTitle,
            statusTag: passed ? '合格' : '不合格',
            statusText: passed ? '考核合格' : '考核不合格，已按制度记录',
            firstText: (first.score || 0) + ' 分',
            retakeText: retake ? (retake.score || 0) + ' 分' : '—',
            firstRecordId: first.id,
            retakeRecordId: retake ? retake.id : '',
            isFailed: !passed,
        };
    }).sort(function (a, b) { return b.examId - a.examId; });
}

// 不合格台账（管理员/超管查看全部员工）
function getWeeklyRecordList() {
    return getWeeklyHistory().map(function (item) {
        let state = 'recorded';
        let stateText = '已记录 · 待按制度处理';
        if (item.statusTag === '合格') {
            state = 'cleared';
            stateText = '考核合格 · 已消除';
        }
        return {
            id: item.examId,
            weekKey: item.weekKey,
            weekText: item.weekText,
            nickname: getProfile().nickname,
            firstScore: item.firstText,
            retakeScore: item.retakeText,
            finalScore: item.firstText,
            reason: item.statusText,
            state: state,
            stateText: stateText,
            canHandle: false,
            handler: '',
            handleNote: '',
            handledAtText: '',
            dateText: item.weekKey,
        };
    });
}

function getWeeklyStats() {
    const history = getWeeklyHistory();
    let passed = 0;
    let retakes = 0;
    history.forEach(function (item) {
        if (item.statusTag === '合格') passed += 1;
        if (item.retakeRecordId) retakes += 1;
    });
    const failures = history.length - passed;
    return {
        participated: history.length,
        passed: passed,
        retakes: retakes,
        failures: failures,
        pendingHandle: failures,
        handled: 0,
        pending: 0,
    };
}

function settleWeeklyRecords() {
    return getWeeklyRecordList();
}

function handleWeeklyRecord() {
    return { ok: false, message: '不合格台账由后端记录，暂不支持在小程序端处置' };
}

function saveWeeklyResult() {
    syncRecords();
}

function getWeeklyMap() {
    const map = {};
    getWeeklyHistory().forEach(function (item) {
        map[item.weekKey] = item;
    });
    return map;
}

// ---------- 统计 ----------
function buildStats() {
    const stat = cache.stat || {};
    const trend = (cache.trend && cache.trend.trend) || [];
    let answered = 0;
    let correct = 0;
    trend.forEach(function (row) {
        answered += row.answerCount || 0;
        correct += row.correctCount || 0;
    });
    const drill = getDrillTotals();
    const dailyStats = getDailyStats();
    const weekly = getWeeklyStats();
    return {
        attempts: stat.recordCount || 0,
        examCount: stat.examCount || 0,
        avgScore: stat.avgScore || 0,
        bestScore: stat.bestScore || 0,
        passCount: stat.passCount || 0,
        answered: answered,
        correct: correct,
        accuracy: answered > 0 ? Math.round((correct / answered) * 100) : 0,
        wrongCount: cache.wrong.length,
        favoriteCount: cache.favorites.length,
        dailyDone: dailyStats.totalDone,
        dailyStreak: dailyStats.streak,
        drillAnswered: drill.answered,
        drillCorrect: drill.correct,
        drillAccuracy: drill.accuracy,
        drillSets: drill.sets,
        weeklyParticipated: weekly.participated,
        weeklyPassed: weekly.passed,
        weeklyFailures: weekly.failures,
        pendingHandle: weekly.pendingHandle,
        handled: weekly.handled,
    };
}

function syncStats() {
    return Promise.all([
        remote.stat().catch(function () { return null; }),
        remote.trend().catch(function () { return null; }),
    ]).then(function (result) {
        cache.stat = result[0];
        cache.trend = result[1];
        return buildStats();
    });
}

function getStats() {
    return buildStats();
}

function syncAll() {
    return Promise.all([
        syncStats(),
        syncRecords(),
        syncWrong(),
        syncFavorites(),
        syncDaily(),
        syncExams(),
    ]).then(function () {
        return buildStats();
    });
}

// ---------- 题库分类 ----------
function syncCategories() {
    return remote.categories().then(function (rows) {
        cache.categories = rows || [];
        return cache.categories;
    }).catch(function () {
        cache.categories = [];
        return cache.categories;
    });
}

function getCategories() {
    return cache.categories;
}

// ---------- 刷题进度（本地缓存 + 后端同步） ----------
// 进度按「用户 + 练习标识」同步到后端，换设备登录后可拉取同一份进度继续刷。
const drillMeta = {};
const drillTimers = {};

function getDrillMap() {
    const map = read(KEY_DRILL, {});
    return map && typeof map === 'object' ? map : {};
}

function getDrill(key) {
    const entry = getDrillMap()[key];
    const answers = entry && entry.answers && typeof entry.answers === 'object' ? entry.answers : {};
    return {
        answers: answers,
        index: (entry && Number(entry.index)) || 0,
        round: (entry && Number(entry.round)) || 1,
        lastQuestionId: (entry && Number(entry.lastQuestionId)) || 0,
        updatedAt: (entry && entry.updatedAt) || 0,
    };
}

function getDrillSummary(key, questionIds) {
    const drill = getDrill(key);
    const ids = questionIds || [];
    let answered = 0;
    let correct = 0;
    ids.forEach(function (id) {
        const answer = drill.answers[id];
        if (!answer) return;
        answered += 1;
        if (answer.correct) correct += 1;
    });
    const total = ids.length;
    return {
        answered: answered,
        correct: correct,
        wrong: answered - correct,
        total: total,
        percent: total > 0 ? Math.round((answered / total) * 100) : 0,
        accuracy: answered > 0 ? Math.round((correct / answered) * 100) : 0,
        finished: total > 0 && answered >= total,
        index: Math.min(Math.max(0, drill.index), Math.max(0, total - 1)),
        round: drill.round,
    };
}

function saveDrillEntry(key, entry) {
    const map = getDrillMap();
    map[key] = entry;
    write(KEY_DRILL, map);
}

// 记录本轮题目顺序、所属分类，供后端保存后换设备恢复同一顺序
function setDrillMeta(key, meta) {
    const current = drillMeta[key] || {};
    const next = {
        categoryId: meta && meta.categoryId !== undefined ? meta.categoryId : current.categoryId,
        questionIds: meta && meta.questionIds ? meta.questionIds : current.questionIds,
        lastQuestionId: meta && meta.lastQuestionId !== undefined ? meta.lastQuestionId : current.lastQuestionId,
    };
    drillMeta[key] = next;
    return next;
}

function drillMetaOf(key) {
    return drillMeta[key] || {};
}

function mergeDrillAnswers(localAnswers, remoteAnswers) {
    const merged = {};
    Object.keys(remoteAnswers || {}).forEach(function (id) {
        merged[id] = remoteAnswers[id];
    });
    Object.keys(localAnswers || {}).forEach(function (id) {
        const mine = localAnswers[id];
        const theirs = merged[id];
        if (!theirs || ((mine && mine.at) || 0) >= ((theirs && theirs.at) || 0)) {
            merged[id] = mine;
        }
    });
    return merged;
}

/**
 * 拉取后端进度并与本地合并。
 * 换设备时本地为空，直接使用后端进度；本机有更新的作答时保留本地并回传。
 * 返回 { answers, index, round, questionIds, lastQuestionId, fromServer }。
 */
function pullDrill(key) {
    return remote.practiceProgress(key).then(function (view) {
        const local = getDrill(key);
        if (!view || !view.drillKey) {
            if (local.updatedAt > 0) pushDrill(key, { immediate: true });
            return {
                drillKey: key,
                answers: local.answers,
                index: local.index,
                round: local.round,
                questionIds: [],
                lastQuestionId: 0,
                fromServer: false,
            };
        }
        const remoteAnswers = view.answers || {};
        const mergedAnswers = mergeDrillAnswers(local.answers, remoteAnswers);
        const remoteTime = timestamp(view.updatedAt);
        const useLocalCursor = local.updatedAt > remoteTime + 1000;
        const entry = {
            answers: mergedAnswers,
            index: useLocalCursor ? local.index : ((view.index || 0) + 0),
            round: Math.max(local.round || 1, view.round || 1),
            lastQuestionId: useLocalCursor ? (local.lastQuestionId || 0) : (view.lastQuestionId || 0),
            updatedAt: Math.max(local.updatedAt || 0, remoteTime),
        };
        saveDrillEntry(key, entry);
        setDrillMeta(key, {
            categoryId: view.categoryId || undefined,
            questionIds: view.questionIds && view.questionIds.length > 0 ? view.questionIds : undefined,
            lastQuestionId: entry.lastQuestionId,
        });
        if (useLocalCursor) {
            // 本机进度更新（可能离线做过题），回传后端
            pushDrill(key, { immediate: true });
        }
        return {
            drillKey: key,
            answers: mergedAnswers,
            index: entry.index,
            round: entry.round,
            questionIds: view.questionIds || [],
            lastQuestionId: entry.lastQuestionId,
            fromServer: true,
        };
    }).catch(function () {
        const local = getDrill(key);
        return {
            drillKey: key,
            answers: local.answers,
            index: local.index,
            round: local.round,
            questionIds: [],
            lastQuestionId: 0,
            fromServer: false,
        };
    });
}

function buildDrillPayload(key) {
    const entry = getDrill(key);
    const meta = drillMetaOf(key);
    const payload = {
        drillKey: key,
        answers: entry.answers,
        index: entry.index,
        round: entry.round,
    };
    if (meta.categoryId) payload.categoryId = meta.categoryId;
    if (meta.questionIds && meta.questionIds.length > 0) payload.questionIds = meta.questionIds;
    if (meta.lastQuestionId !== undefined && meta.lastQuestionId !== null) {
        payload.lastQuestionId = meta.lastQuestionId;
    }
    return payload;
}

/**
 * 上报进度。默认 500ms 去抖，避免翻页/答题频繁请求；immediate 立即上报。
 */
function pushDrill(key, options) {
    const opts = options || {};
    if (drillTimers[key]) {
        clearTimeout(drillTimers[key]);
        drillTimers[key] = null;
    }
    if (!api.getToken()) return Promise.resolve(null);
    const fire = function () {
        drillTimers[key] = null;
        return remote.savePracticeProgress(buildDrillPayload(key)).catch(function () {
            return null;
        });
    };
    if (opts.immediate) return fire();
    return new Promise(function (resolve) {
        drillTimers[key] = setTimeout(function () {
            fire().then(resolve);
        }, 500);
    });
}

function saveDrillCursor(key, index, questionId) {
    const map = getDrillMap();
    const entry = map[key] || { answers: {}, index: 0, round: 1 };
    entry.index = Math.max(0, Number(index) || 0);
    entry.updatedAt = Date.now();
    if (questionId) entry.lastQuestionId = questionId;
    map[key] = entry;
    write(KEY_DRILL, map);
    if (questionId) setDrillMeta(key, { lastQuestionId: questionId });
    pushDrill(key);
    return entry;
}

function recordDrillAnswer(key, question, chosen, correct) {
    if (!question || !question.id) return null;
    const map = getDrillMap();
    const entry = map[key] || { answers: {}, index: 0, round: 1 };
    entry.answers[question.id] = {
        chosen: (chosen || []).slice(),
        correct: !!correct,
        at: Date.now(),
    };
    entry.lastQuestionId = question.questionId || question.id;
    entry.updatedAt = Date.now();
    map[key] = entry;
    write(KEY_DRILL, map);
    const total = read(KEY_DRILL_TOTAL, { answered: 0, correct: 0 });
    total.answered = (total.answered || 0) + 1;
    total.correct = (total.correct || 0) + (correct ? 1 : 0);
    write(KEY_DRILL_TOTAL, total);
    setDrillMeta(key, { lastQuestionId: question.questionId || question.id });
    pushDrill(key);
    return entry;
}

function clearDrillAnswer(key, questionId) {
    const map = getDrillMap();
    const entry = map[key];
    if (!entry || !entry.answers) return;
    delete entry.answers[questionId];
    entry.updatedAt = Date.now();
    write(KEY_DRILL, map);
    pushDrill(key);
}

function resetDrill(key) {
    const map = getDrillMap();
    const previous = map[key] || { round: 1 };
    map[key] = {
        answers: {},
        index: 0,
        round: (Number(previous.round) || 1) + 1,
        lastQuestionId: 0,
        updatedAt: Date.now(),
    };
    write(KEY_DRILL, map);
    setDrillMeta(key, { lastQuestionId: 0 });
    pushDrill(key, { immediate: true });
    return map[key];
}

function getDrillTotals() {
    const total = read(KEY_DRILL_TOTAL, { answered: 0, correct: 0 });
    const answered = (total && total.answered) || 0;
    const correct = (total && total.correct) || 0;
    return {
        answered: answered,
        correct: correct,
        accuracy: answered > 0 ? Math.round((correct / answered) * 100) : 0,
        sets: Object.keys(getDrillMap()).length,
    };
}

// ---------- 个人题集刷题选择 ----------
function setPracticeSelection(ids, meta) {
    const clean = (ids || []).filter(function (id) { return !!id; });
    write(KEY_PRACTICE, {
        ids: clean,
        source: (meta && meta.source) || 'wrong',
        topic: (meta && meta.topic) || '',
        at: Date.now(),
    });
    return clean;
}

function getPracticeSelection() {
    const value = read(KEY_PRACTICE, null);
    if (!value || !Array.isArray(value.ids)) return { ids: [], source: 'wrong', topic: '' };
    return value;
}

// ---------- 提醒已读状态 ----------
function getNoticeReadMap() {
    const value = read(KEY_NOTICE_READ, {});
    return value && typeof value === 'object' ? value : {};
}

function markNoticeRead(id) {
    const map = getNoticeReadMap();
    map[id] = Date.now();
    write(KEY_NOTICE_READ, map);
    return map;
}

function markAllNoticesRead(ids) {
    const map = getNoticeReadMap();
    const now = Date.now();
    (ids || []).forEach(function (id) { map[id] = now; });
    write(KEY_NOTICE_READ, map);
    return map;
}

function syncNotices() {
    return remote.notices(20).then(function (rows) {
        cache.notices = rows || [];
        return cache.notices;
    }).catch(function () {
        cache.notices = [];
        return cache.notices;
    });
}

function getNotices() {
    return cache.notices;
}

// ---------- 格式化 ----------
const formatDuration = adapter.formatDuration;

function formatDate(value) {
    if (!value) return '';
    if (typeof value === 'number') {
        const date = new Date(value);
        if (isNaN(date.getTime())) return '';
        return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate())
            + ' ' + pad(date.getHours()) + ':' + pad(date.getMinutes());
    }
    return String(value).replace('T', ' ').slice(0, 16);
}

function clearAll() {
    try {
        wx.removeStorageSync(KEY_DRILL);
        wx.removeStorageSync(KEY_DRILL_TOTAL);
        wx.removeStorageSync(KEY_PRACTICE);
        wx.removeStorageSync(KEY_NOTICE_READ);
        return true;
    } catch (error) {
        return false;
    }
}

module.exports = {
    getProfile: getProfile,
    setNickname: setNickname,
    refreshUser: refreshUser,
    getRecords: getRecords,
    syncRecords: syncRecords,
    addRecord: addRecord,
    getWrongBook: getWrongBook,
    getWrongList: getWrongList,
    removeWrong: removeWrong,
    clearWrong: clearWrong,
    syncWrong: syncWrong,
    syncWrongBook: syncWrongBook,
    getFavoriteBook: getFavoriteBook,
    getFavoriteList: getFavoriteList,
    isFavorite: isFavorite,
    toggleFavorite: toggleFavorite,
    removeFavorite: removeFavorite,
    clearFavorite: clearFavorite,
    syncFavorites: syncFavorites,
    getDailyMap: getDailyMap,
    getDailyInfo: getDailyInfo,
    getDailyStatus: getDailyStatus,
    markDailyDone: markDailyDone,
    getDailyStats: getDailyStats,
    syncDaily: syncDaily,
    getExams: getExams,
    syncExams: syncExams,
    findWeeklyExam: findWeeklyExam,
    getDrillMap: getDrillMap,
    getDrill: getDrill,
    getDrillSummary: getDrillSummary,
    setDrillMeta: setDrillMeta,
    pullDrill: pullDrill,
    pushDrill: pushDrill,
    saveDrillCursor: saveDrillCursor,
    recordDrillAnswer: recordDrillAnswer,
    clearDrillAnswer: clearDrillAnswer,
    resetDrill: resetDrill,
    getDrillTotals: getDrillTotals,
    getWeeklyMap: getWeeklyMap,
    getWeeklyStatus: getWeeklyStatus,
    canRetake: canRetake,
    saveWeeklyResult: saveWeeklyResult,
    getWeeklyHistory: getWeeklyHistory,
    getWeeklyRecordList: getWeeklyRecordList,
    getWeeklyStats: getWeeklyStats,
    settleWeeklyRecords: settleWeeklyRecords,
    handleWeeklyRecord: handleWeeklyRecord,
    getNoticeReadMap: getNoticeReadMap,
    markNoticeRead: markNoticeRead,
    markAllNoticesRead: markAllNoticesRead,
    syncNotices: syncNotices,
    getNotices: getNotices,
    setPracticeSelection: setPracticeSelection,
    getPracticeSelection: getPracticeSelection,
    getStats: getStats,
    syncStats: syncStats,
    syncAll: syncAll,
    getCategories: getCategories,
    syncCategories: syncCategories,
    getLeaderboard: getLeaderboard,
    formatDuration: formatDuration,
    formatDate: formatDate,
    clearAll: clearAll,
};
