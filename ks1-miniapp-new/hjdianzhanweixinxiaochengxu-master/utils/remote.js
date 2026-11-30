// 后端接口清单。页面不直接拼接 URL，统一从这里调用。

const api = require('./api');

function get(path, params) {
    return api.request(path, { params: params });
}

function post(path, data) {
    return api.request(path, { method: 'POST', data: data });
}

function put(path, data) {
    return api.request(path, { method: 'PUT', data: data });
}

function del(path) {
    return api.request(path, { method: 'DELETE' });
}

const remote = {
    // ---------- 登录与账号 ----------
    login: function (username, password) {
        return post('/api/v1/auth/login', { username: username, password: password });
    },
    me: function () {
        return get('/api/v1/auth/me');
    },
    updateProfile: function (data) {
        return put('/api/v1/auth/profile', data);
    },
    changePassword: function (oldPassword, newPassword) {
        return post('/api/v1/auth/password', { oldPassword: oldPassword, newPassword: newPassword });
    },

    // ---------- 题库与练习 ----------
    categories: function () {
        return get('/api/v1/student/categories');
    },
    browseQuestions: function (categoryId, page, size) {
        return get('/api/v1/student/questions/browse', { categoryId: categoryId, page: page, size: size });
    },
    startPractice: function (categoryId, count) {
        return get('/api/v1/student/questions/practice', { categoryId: categoryId, count: count });
    },
    checkPractice: function (questionId, answerText) {
        return post('/api/v1/student/questions/practice/check', {
            questionId: questionId,
            answerText: answerText,
        });
    },

    // ---------- 刷题进度（换设备续刷） ----------
    practiceProgress: function (drillKey) {
        return get('/api/v1/student/practice/progress', { drillKey: drillKey });
    },
    practiceProgressList: function () {
        return get('/api/v1/student/practice/progress/list');
    },
    savePracticeProgress: function (data) {
        return put('/api/v1/student/practice/progress', data);
    },
    resetPracticeProgress: function (drillKey) {
        return del('/api/v1/student/practice/progress?drillKey=' + encodeURIComponent(drillKey));
    },

    // ---------- 每日练习 ----------
    dailyToday: function () {
        return get('/api/v1/student/daily-practice/today');
    },
    dailyHistory: function (days) {
        return get('/api/v1/student/daily-practice/history', { days: days || 30 });
    },

    // ---------- 考试 ----------
    exams: function () {
        return get('/api/v1/student/exams');
    },
    startExam: function (examId) {
        return post('/api/v1/student/exams/' + examId + '/start');
    },
    submitExam: function (recordId, answers, switchCount) {
        return post('/api/v1/student/records/' + recordId + '/submit', {
            answers: answers,
            switchCount: switchCount || 0,
        });
    },
    records: function () {
        return get('/api/v1/student/records');
    },
    recordDetail: function (recordId) {
        return get('/api/v1/student/records/' + recordId);
    },
    stat: function () {
        return get('/api/v1/student/stat');
    },
    trend: function () {
        return get('/api/v1/student/stat/trend');
    },

    // ---------- 错题本 ----------
    wrongBook: function () {
        return get('/api/v1/student/wrong-book');
    },
    removeWrong: function (id) {
        return del('/api/v1/student/wrong-book/' + id);
    },
    wrongPractice: function (count) {
        return get('/api/v1/student/wrong-book/practice', { count: count || 20 });
    },
    checkWrong: function (answers) {
        return post('/api/v1/student/wrong-book/practice/check', { answers: answers });
    },

    // ---------- 收藏夹 ----------
    favorites: function () {
        return get('/api/v1/student/favorites');
    },
    favoriteCount: function () {
        return get('/api/v1/student/favorites/count');
    },
    addFavorite: function (questionId) {
        return post('/api/v1/student/favorites/' + questionId);
    },
    removeFavorite: function (questionId) {
        return del('/api/v1/student/favorites/' + questionId);
    },
    favoritePractice: function (count) {
        return get('/api/v1/student/favorites/practice', { count: count || 20 });
    },
    checkFavorite: function (answers) {
        return post('/api/v1/student/favorites/practice/check', { answers: answers });
    },

    // ---------- 公告 ----------
    notices: function (limit) {
        return get('/api/v1/student/notices', { limit: limit || 5 });
    },

    // ---------- 管理端（管理员只读） ----------
    adminExams: function (keyword) {
        return get('/api/v1/admin/exams', { keyword: keyword });
    },
    adminExamRecords: function (examId) {
        return get('/api/v1/admin/exams/' + examId + '/records');
    },
    adminRecordDetail: function (recordId) {
        return get('/api/v1/admin/records/' + recordId);
    },
    adminStat: function () {
        return get('/api/v1/admin/stat');
    },
    adminDailyList: function (days) {
        return get('/api/v1/admin/daily-practice/list', { days: days || 30 });
    },
    adminDailyParticipation: function (id) {
        return get('/api/v1/admin/daily-practice/participation/' + id);
    },

    // ---------- 超级管理端 ----------
    superCategories: function () {
        return get('/api/v1/super/categories');
    },
    superCreateCategory: function (data) {
        return post('/api/v1/super/categories', data);
    },
    superUpdateCategory: function (id, data) {
        return put('/api/v1/super/categories/' + id, data);
    },
    superDeleteCategory: function (id) {
        return del('/api/v1/super/categories/' + id);
    },
    superQuestions: function (params) {
        return get('/api/v1/super/questions', params);
    },
    superQuestion: function (id) {
        return get('/api/v1/super/questions/' + id);
    },
    superCreateQuestion: function (data) {
        return post('/api/v1/super/questions', data);
    },
    superUpdateQuestion: function (id, data) {
        return put('/api/v1/super/questions/' + id, data);
    },
    superDeleteQuestion: function (id) {
        return del('/api/v1/super/questions/' + id);
    },
    superImportQuestions: function (items) {
        return post('/api/v1/super/questions/import', items);
    },
    superExams: function (keyword) {
        return get('/api/v1/super/exams', { keyword: keyword });
    },
    superCreateExam: function (data) {
        return post('/api/v1/super/exams', data);
    },
    superUpdateExam: function (id, data) {
        return put('/api/v1/super/exams/' + id, data);
    },
    superPublishExam: function (id, published) {
        return post('/api/v1/super/exams/' + id + '/publish?published=' + published);
    },
    superDeleteExam: function (id) {
        return del('/api/v1/super/exams/' + id);
    },
    superConfig: function () {
        return get('/api/v1/super/config');
    },
    superSaveConfig: function (values) {
        return put('/api/v1/super/config', { values: values });
    },
    superWeeklyConfig: function () {
        return get('/api/v1/super/weekly-config');
    },
    superSaveWeeklyConfig: function (items) {
        return put('/api/v1/super/weekly-config', { items: items });
    },
    superGenerateWeekly: function (date) {
        return post('/api/v1/super/weekly-exam/generate?date=' + (date || ''));
    },
    superDailyConfig: function () {
        return get('/api/v1/super/daily-practice/config');
    },
    superDailyList: function (days) {
        return get('/api/v1/super/daily-practice/list', { days: days || 30 });
    },
    superGenerateDaily: function (date, force) {
        return post('/api/v1/super/daily-practice/generate?date=' + (date || '') + '&force=' + (force ? 'true' : 'false'));
    },
    superDailyParticipation: function (id) {
        return get('/api/v1/super/daily-practice/participation/' + id);
    },
    superLogs: function (keyword, page, size) {
        return get('/api/v1/super/logs', { keyword: keyword, page: page || 1, size: size || 20 });
    },
    superNotices: function (status, page, size) {
        return get('/api/v1/super/notices', { status: status, page: page || 1, size: size || 20 });
    },
    superCreateNotice: function (data) {
        return post('/api/v1/super/notices', data);
    },
    superUpdateNotice: function (id, data) {
        return put('/api/v1/super/notices/' + id, data);
    },
    superPublishNotice: function (id, status) {
        return post('/api/v1/super/notices/' + id + '/publish?status=' + status);
    },
    superDeleteNotice: function (id) {
        return del('/api/v1/super/notices/' + id);
    },
};

module.exports = remote;
