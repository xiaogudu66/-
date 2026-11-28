// 离线题库缓存：从后端把题库全文（题干、选项、答案、解析）拉取后写入本机存储，
// 供现场无网络时检索浏览。数据来源为后端，不再使用随包内置的静态题库。

const adapter = require('./adapter');
const remote = require('./remote');
const store = require('./store');

const KEY_CACHE = 'exam_offline_cache_v1';
const CACHE_SCHEMA = 'offline-remote-v1';
const PAGE_SIZE = 200;

const TYPE_LABELS = {
    single: '单选题',
    multiple: '多选题',
    judge: '判断题',
};

function read() {
    try {
        const value = wx.getStorageSync(KEY_CACHE);
        if (value === '' || value === undefined || value === null) return null;
        return value;
    } catch (error) {
        return null;
    }
}

function write(payload) {
    try {
        wx.setStorageSync(KEY_CACHE, payload);
        return true;
    } catch (error) {
        return false;
    }
}

function formatDate(timestamp) {
    const d = new Date(timestamp);
    if (isNaN(d.getTime())) return '';
    const pad = function (n) { return n < 10 ? '0' + n : String(n); };
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())
        + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
}

// 分页拉取后端全部题目
function fetchAll() {
    const result = [];
    function loadPage(pageNo) {
        return remote.browseQuestions(null, pageNo, PAGE_SIZE).then(function (data) {
            const rows = (data && data.records) || [];
            rows.forEach(function (row) { result.push(row); });
            const total = (data && data.total) || 0;
            if (rows.length > 0 && result.length < total) {
                return loadPage(pageNo + 1);
            }
            return result;
        });
    }
    return loadPage(1);
}

function toCacheQuestion(row) {
    const options = adapter.mapOptions(row.options);
    const answer = [];
    options.forEach(function (option) {
        if (option.isRight) answer.push(option.key);
    });
    return {
        id: String(row.id),
        topic: row.categoryId === null || row.categoryId === undefined ? '' : String(row.categoryId),
        topicLabel: row.categoryName || '未分类',
        point: row.tags || '',
        type: adapter.typeOf(row.quType),
        stem: row.content || '',
        options: options.map(function (option) { return { key: option.key, text: option.text }; }),
        answer: answer,
        explanation: row.analysis || '',
    };
}

function buildCache() {
    return fetchAll().then(function (rows) {
        const questions = rows.map(toCacheQuestion);
        const counts = {};
        questions.forEach(function (q) {
            counts[q.topic] = (counts[q.topic] || 0) + 1;
        });
        const categories = store.getCategories();
        const topics = (categories || [])
            .filter(function (item) { return item.categoryId !== null && item.categoryId !== undefined; })
            .map(function (item) {
                return {
                    id: String(item.categoryId),
                    label: item.categoryName || '题库',
                    subtitle: item.remark || '',
                    count: counts[String(item.categoryId)] || 0,
                };
            });
        const payload = {
            schema: CACHE_SCHEMA,
            signature: CACHE_SCHEMA + '-' + questions.length,
            cachedAt: Date.now(),
            questionCount: questions.length,
            topicCount: topics.length,
            topics: topics,
            questions: questions,
        };
        const ok = write(payload);
        return { ok: ok, message: ok ? '离线题库已更新' : '本机空间不足，缓存写入失败', stats: getStats() };
    }).catch(function (error) {
        return { ok: false, message: error.message || '拉取题库失败', stats: getStats() };
    });
}

function ensureCache() {
    const cache = read();
    if (cache && Array.isArray(cache.questions) && cache.questions.length > 0) {
        return { ok: true, reused: true, message: '离线题库已是最新', stats: getStats() };
    }
    buildCache();
    return { ok: true, reused: false, message: '正在从后端同步题库', stats: getStats() };
}

function getCache() {
    const cache = read();
    if (!cache || !Array.isArray(cache.questions)) return null;
    return cache;
}

function getStats() {
    const cache = getCache();
    if (!cache) {
        return {
            cached: false,
            questionCount: 0,
            topicCount: 0,
            sizeKB: 0,
            cachedAtText: '未缓存',
            signature: '',
            isLatest: false,
            statusText: '尚未建立离线缓存',
            coverageText: '点击「立即缓存」后即可无网浏览',
        };
    }
    let size = 0;
    try {
        size = Math.round(JSON.stringify(cache).length / 1024);
    } catch (error) {
        size = 0;
    }
    return {
        cached: true,
        questionCount: cache.questionCount,
        topicCount: cache.topicCount,
        sizeKB: size,
        cachedAtText: formatDate(cache.cachedAt),
        signature: cache.signature,
        isLatest: true,
        statusText: '离线题库已就绪',
        coverageText: cache.topicCount + ' 类题库 · 共 ' + cache.questionCount + ' 题 · 约 ' + size + ' KB',
    };
}

function getTopics() {
    const cache = getCache();
    const list = cache ? cache.topics : (store.getCategories() || [])
        .filter(function (item) { return item.categoryId !== null && item.categoryId !== undefined; })
        .map(function (item) {
            return { id: String(item.categoryId), label: item.categoryName || '题库', subtitle: item.remark || '', count: 0 };
        });
    return [{ id: 'all', label: '全部题库', subtitle: '', count: cache ? cache.questionCount : 0 }].concat(list);
}

function answerLabel(question) {
    return (question.answer || []).map(function (key) {
        for (let i = 0; i < question.options.length; i += 1) {
            if (question.options[i].key === key) return key + '. ' + question.options[i].text;
        }
        return key;
    }).join('、');
}

function formatQuestion(question, index) {
    return {
        id: question.id,
        number: index + 1,
        topic: question.topic,
        topicLabel: question.topicLabel,
        point: question.point,
        type: question.type,
        typeLabel: TYPE_LABELS[question.type] || '题目',
        stem: question.stem,
        options: question.options.map(function (o) { return o.key + '. ' + o.text; }),
        answerText: answerLabel(question),
        explanation: question.explanation || '本题暂无解析',
        expanded: false,
    };
}

function search(keyword, topic, type) {
    const cache = getCache();
    if (!cache) return [];
    const kw = String(keyword || '').trim().toLowerCase();
    const topicId = topic || 'all';
    const typeId = type || 'all';
    const result = [];
    for (let i = 0; i < cache.questions.length; i += 1) {
        const q = cache.questions[i];
        if (topicId !== 'all' && q.topic !== topicId) continue;
        if (typeId !== 'all' && q.type !== typeId) continue;
        if (kw) {
            const haystack = (q.stem + ' ' + q.point + ' ' + q.topicLabel + ' ' + q.explanation).toLowerCase();
            if (haystack.indexOf(kw) < 0) continue;
        }
        result.push(formatQuestion(q, result.length));
    }
    return result;
}

function exportText(keyword, topic, type) {
    const list = search(keyword, topic, type);
    if (list.length === 0) return '当前筛选没有题目';
    const lines = ['离线题库 · ' + getStats().coverageText, '导出条件：题库 ' + (topic || 'all')
        + ' / 题型 ' + (type || 'all') + ' / 关键词 ' + (keyword || '无'), ''];
    for (let i = 0; i < list.length; i += 1) {
        const q = list[i];
        lines.push((i + 1) + '. [' + q.topicLabel + ' · ' + q.typeLabel + '] ' + q.stem);
        for (let j = 0; j < q.options.length; j += 1) lines.push('   ' + q.options[j]);
        lines.push('   标准答案：' + q.answerText);
        lines.push('   解析：' + q.explanation);
        lines.push('');
    }
    return lines.join('\n');
}

function clearCache() {
    try {
        wx.removeStorageSync(KEY_CACHE);
        return true;
    } catch (error) {
        return false;
    }
}

module.exports = {
    TYPE_LABELS: TYPE_LABELS,
    buildCache: buildCache,
    ensureCache: ensureCache,
    getCache: getCache,
    getStats: getStats,
    getTopics: getTopics,
    search: search,
    exportText: exportText,
    clearCache: clearCache,
};
