// 后端数据模型 -> 页面模型 的转换层。
// 后端字段：questionId / quType(1单选 2多选 3判断) / content / options[{id,optionText,isRight,sortNo}]
// 页面字段：id / type(single|multiple|judge) / stem / options[{id,key,text}]

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

const TYPE_TEXT = { single: '单选题', multiple: '多选题', judge: '判断题' };

function typeOf(quType) {
    if (quType === 2) return 'multiple';
    if (quType === 3) return 'judge';
    return 'single';
}

function typeLabel(type) {
    return TYPE_TEXT[type] || '题目';
}

function mapOptions(list) {
    return (list || []).map(function (option, index) {
        return {
            id: option.id,
            key: LETTERS.charAt(index),
            text: option.optionText || option.text || '',
            isRight: option.isRight === 1 || option.isRight === true,
        };
    });
}

// 练习接口：{questionId, quType, content, categoryName, options, index, totalCount}
function toPracticeQuestion(item, score) {
    return {
        id: String(item.questionId),
        questionId: item.questionId,
        type: typeOf(item.quType),
        stem: item.content || '',
        topicLabel: item.categoryName || '综合考点',
        topic: item.categoryName || '',
        point: '',
        options: mapOptions(item.options),
        answer: [],
        explanation: '',
        score: score || 10,
        index: Math.max(0, (item.index || 1) - 1),
        totalCount: item.totalCount || 0,
    };
}

// 开考接口：{questionId, quType, content, score, options}
function toExamQuestion(item) {
    return {
        id: String(item.questionId),
        questionId: item.questionId,
        type: typeOf(item.quType),
        stem: item.content || '',
        topicLabel: '综合考点',
        topic: '',
        point: '',
        options: mapOptions(item.options),
        answer: [],
        explanation: '',
        score: item.score || 0,
    };
}

// 成绩详情单题：{questionId, quType, content, myAnswer, rightAnswer, isCorrect, score, fullScore, analysis, options}
function toAnswerDetail(item, index) {
    const options = mapOptions(item.options);
    const rightKeys = String(item.rightAnswer || '').split(',').filter(function (key) { return !!key; });
    const myKeys = String(item.myAnswer || '').split(',').filter(function (key) { return !!key; });
    const question = {
        id: String(item.questionId),
        questionId: item.questionId,
        type: typeOf(item.quType),
        stem: item.content || '',
        topicLabel: '综合考点',
        topic: '',
        point: '',
        options: options,
        answer: rightKeys,
        explanation: item.analysis || '',
        score: item.fullScore || 0,
    };
    return {
        number: index + 1,
        questionId: item.questionId,
        question: question,
        type: question.type,
        typeLabel: typeLabel(question.type),
        chosen: myKeys,
        correct: item.isCorrect === 1,
        score: item.fullScore || 0,
        gotScore: item.score || 0,
        yourAnswerText: answerText(question, myKeys) || '未作答',
        rightAnswerText: answerText(question, rightKeys),
        explanationText: item.analysis || '本题暂无解析，请以标准答案为准。',
        favorited: false,
    };
}

// 用户选择（字母数组）转文字，如 A. 工作票制度、C. 操作票制度
function answerText(question, keys) {
    if (!keys || keys.length === 0) return '';
    const options = (question && question.options) || [];
    const parts = [];
    keys.forEach(function (key) {
        let text = '';
        for (let i = 0; i < options.length; i += 1) {
            if (options[i].key === key) {
                text = options[i].text;
                break;
            }
        }
        parts.push(text ? key + '. ' + text : key);
    });
    return parts.join('、');
}

function sortKeys(keys) {
    return (keys || []).slice().sort().join(',');
}

function isAnswerCorrect(question, chosen) {
    return sortKeys(chosen) === sortKeys(question.answer || []);
}

// 选项 id 数组（考试提交需要传选项 id，逗号分隔）
function idsOf(question, keys) {
    const options = (question && question.options) || [];
    return (keys || []).map(function (key) {
        for (let i = 0; i < options.length; i += 1) {
            if (options[i].key === key) return options[i].id;
        }
        return null;
    }).filter(function (id) { return id !== null && id !== undefined; });
}

function pad(value) {
    const number = Number(value) || 0;
    return number < 10 ? '0' + number : String(number);
}

function formatDuration(seconds) {
    const total = Math.max(0, Math.floor(Number(seconds) || 0));
    return pad(Math.floor(total / 60)) + ':' + pad(total % 60);
}

// 后端返回 2026-11-27T09:01:47 -> 2026-11-27 09:01
function formatTime(value) {
    if (!value) return '--';
    return String(value).replace('T', ' ').slice(0, 16);
}

function todayKey() {
    const d = new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}

module.exports = {
    LETTERS: LETTERS,
    TYPE_TEXT: TYPE_TEXT,
    typeOf: typeOf,
    typeLabel: typeLabel,
    mapOptions: mapOptions,
    toPracticeQuestion: toPracticeQuestion,
    toExamQuestion: toExamQuestion,
    toAnswerDetail: toAnswerDetail,
    answerText: answerText,
    isAnswerCorrect: isAnswerCorrect,
    idsOf: idsOf,
    formatDuration: formatDuration,
    formatTime: formatTime,
    todayKey: todayKey,
};
