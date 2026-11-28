// 题库分类（来自后端 /api/v1/student/categories）。
// 题目不再内置在前端，全部通过后端题库练习接口按需获取。

const adapter = require('./adapter');
const store = require('./store');

const bank = {
    PAPERS: [],
    TOPICS: [],
    TOPIC_LABELS: {},
    LEGACY_LABEL: '综合考点',
    loaded: false,
};

// 拉取分类与题量，返回题库卡片数组
function load() {
    return store.syncCategories().then(function (categories) {
        const list = (categories || []).filter(function (item) {
            return item.categoryId !== null && item.categoryId !== undefined;
        });
        bank.PAPERS = list.map(function (item, index) {
            return {
                id: String(item.categoryId),
                categoryId: item.categoryId,
                indexText: ('0' + (index + 1)).slice(-2),
                title: item.categoryName || '未命名题库',
                subtitle: item.remark || '分类练习',
                badge: (item.questionCount || 0) + ' 题',
                questionCount: item.questionCount || 0,
            };
        });
        bank.TOPICS = list.map(function (item) {
            return {
                id: String(item.categoryId),
                label: item.categoryName || '未命名题库',
                subtitle: item.remark || '',
                count: item.questionCount || 0,
            };
        });
        bank.TOPIC_LABELS = {};
        bank.TOPICS.forEach(function (topic) {
            bank.TOPIC_LABELS[topic.id] = topic.label;
        });
        bank.loaded = true;
        return bank.PAPERS;
    });
}

function getPaper(id) {
    if (!id) return null;
    for (let i = 0; i < bank.PAPERS.length; i += 1) {
        if (bank.PAPERS[i].id === String(id)) return bank.PAPERS[i];
    }
    return null;
}

function getTopic(id) {
    for (let i = 0; i < bank.TOPICS.length; i += 1) {
        if (bank.TOPICS[i].id === String(id)) return bank.TOPICS[i];
    }
    return null;
}

function totalQuestionCount() {
    let total = 0;
    bank.PAPERS.forEach(function (paper) {
        total += paper.questionCount || 0;
    });
    return total;
}

// 兼容旧调用：题目一律由后端接口获取，这里不再返回本地题目。
function getQuestionsByTopic() {
    return [];
}

function getPaperQuestions() {
    return [];
}

function getQuestion() {
    return null;
}

function normalizeTopic(question) {
    if (!question) return 'all';
    if (question.topic) return String(question.topic);
    return 'all';
}

function isAnswerCorrect(question, chosen) {
    return adapter.isAnswerCorrect(question, chosen);
}

function answerText(question, keys) {
    return adapter.answerText(question, keys);
}

bank.load = load;
bank.getPaper = getPaper;
bank.getTopic = getTopic;
bank.totalQuestionCount = totalQuestionCount;
bank.getQuestionsByTopic = getQuestionsByTopic;
bank.getPaperQuestions = getPaperQuestions;
bank.getQuestion = getQuestion;
bank.normalizeTopic = normalizeTopic;
bank.isAnswerCorrect = isAnswerCorrect;
bank.answerText = answerText;

module.exports = bank;
