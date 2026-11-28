const store = require('../../utils/store');
const adapter = require('../../utils/adapter');
const remote = require('../../utils/remote');
const api = require('../../utils/api');
const weekly = require('../../utils/weekly');

Page({
    data: {
        found: false,
        loading: true,
        paperTitle: '',
        score: 0,
        totalScore: 100,
        correctCount: 0,
        questionCount: 0,
        accuracy: 0,
        wrongCount: 0,
        durationText: '00:00',
        dateText: '',
        autoSubmitted: false,
        details: [],
        visibleDetails: [],
        filter: 'all',
        paperId: '',
        mode: 'paper',
        isPaperMode: false,
        retryText: '继续练习',
        isWeekly: false,
        passScore: 0,
        pass: false,
        passText: '',
        violations: 0,
        switchLimit: 3,
        violationText: '',
        weeklyStatusText: '',
        canRetake: false,
        recordNotice: '',
    },

    onLoad(options) {
        if (!api.requireLogin()) return;
        this.recordId = options && options.id;
        this.notice = options && options.notice ? decodeURIComponent(options.notice) : '';
        if (!this.recordId) {
            this.setData({ found: false, loading: false });
            return;
        }
        this.load();
    },

    load() {
        const page = this;
        Promise.all([
            remote.recordDetail(this.recordId),
            store.syncFavorites(),
        ]).then(function (result) {
            const detail = result[0] || {};
            const record = detail.record || {};
            const details = (detail.answers || []).map(function (item, index) {
                return adapter.toAnswerDetail(item, index);
            });
            details.forEach(function (item) {
                item.favorited = store.isFavorite(item.questionId);
            });
            const isWeekly = String(record.examTitle || '').indexOf('周考') >= 0;
            const passScore = record.passScore || 0;
            const pass = isWeekly ? (record.score || 0) >= passScore : false;
            const questionCount = record.totalCount || details.length;
            const totalScore = record.totalScore || 100;
            page.setData({
                found: true,
                loading: false,
                paperTitle: record.examTitle || '考试',
                score: record.score || 0,
                totalScore: totalScore,
                correctCount: record.correctCount || 0,
                questionCount: questionCount,
                accuracy: questionCount > 0 ? Math.round(((record.correctCount || 0) / questionCount) * 100) : 0,
                wrongCount: questionCount - (record.correctCount || 0),
                durationText: adapter.formatDuration(record.costSeconds || 0),
                dateText: adapter.formatTime(record.submittedAt),
                autoSubmitted: false,
                details: details,
                visibleDetails: details,
                filter: 'all',
                paperId: record.examId,
                mode: isWeekly ? 'weekly' : (String(record.examTitle || '').indexOf('每日') >= 0 ? 'daily' : 'paper'),
                isPaperMode: false,
                retryText: isWeekly ? '返回周考中心' : '再练一次（逐题解析）',
                isWeekly: isWeekly,
                passScore: passScore,
                pass: pass,
                passText: isWeekly
                    ? (pass ? '考核合格（' + record.score + ' 分 ≥ ' + passScore + ' 分）'
                        : '考核不合格（' + record.score + ' 分 < ' + passScore + ' 分）')
                    : '',
                violations: record.switchCount || 0,
                switchLimit: weekly.MAX_SWITCHES,
                violationText: page.notice,
                weeklyStatusText: '',
                canRetake: false,
                recordNotice: '',
            });
        }).catch(function (error) {
            page.setData({ found: false, loading: false });
            api.toast(error.message || '加载成绩失败');
        });
    },

    filterTap(event) {
        const value = event.currentTarget.dataset.value;
        this.setData({ filter: value });
        this.applyFilter(value);
    },

    applyFilter(value) {
        const details = this.data.details;
        const visible = value === 'wrong'
            ? details.filter(function (item) { return !item.correct; })
            : details;
        this.setData({ visibleDetails: visible });
    },

    // 交卷后可直接收藏任意题目，收藏题进入个人题集
    favoriteTap(event) {
        const page = this;
        const id = event.currentTarget.dataset.id;
        const details = this.data.details;
        let target = null;
        for (let i = 0; i < details.length; i += 1) {
            if (String(details[i].questionId) === String(id)) target = details[i];
        }
        if (!target) return;
        store.toggleFavorite(target.question).then(function (nowFavorite) {
            target.favorited = nowFavorite;
            page.setData({ details: details });
            page.applyFilter(page.data.filter);
            api.toast(nowFavorite ? '已加入收藏' : '已取消收藏');
        }).catch(function (error) {
            api.toast(error.message || '操作失败');
        });
    },

    goRetake() {
        wx.redirectTo({ url: '/pages/weekly/weekly' });
    },

    goWeekly() {
        wx.navigateTo({ url: '/pages/weekly/weekly' });
    },

    retry() {
        if (this.data.isWeekly) {
            wx.redirectTo({ url: '/pages/weekly/weekly' });
            return;
        }
        if (this.data.mode === 'daily') {
            wx.redirectTo({ url: '/pages/exam/exam?mode=daily' });
            return;
        }
        wx.switchTab({ url: '/pages/index/index' });
    },

    goExam() {
        wx.switchTab({ url: '/pages/index/index' });
    },

    goCollection() {
        wx.navigateTo({ url: '/pages/wrong/wrong' });
    },

    goRank() {
        wx.switchTab({ url: '/pages/rank/rank' });
    },

    goHome() {
        wx.reLaunch({ url: '/pages/index/index' });
    },
});
