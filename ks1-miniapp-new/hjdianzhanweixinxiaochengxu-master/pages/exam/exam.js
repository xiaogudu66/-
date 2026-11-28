const weekly = require('../../utils/weekly');
const store = require('../../utils/store');
const adapter = require('../../utils/adapter');
const remote = require('../../utils/remote');
const api = require('../../utils/api');

Page({
    data: {
        paperTitle: '考试',
        mode: 'paper',
        modeHint: '',
        questionCount: 0,
        currentIndex: 0,
        currentNumber: 1,
        currentQuestion: null,
        typeLabel: '单选题',
        multipleHint: false,
        cardList: [],
        answeredCount: 0,
        progressPercent: 0,
        timeText: '00:00',
        timeWarning: false,
        cardVisible: false,
        submitted: false,
        favorited: false,
        favoriteCount: 0,
        isWeekly: false,
        weeklyKind: '',
        switchCount: 0,
        switchLimit: 3,
        antiCheatText: '',
        loading: true,
    },

    onLoad(options) {
        if (!api.requireLogin()) return;
        const mode = options && options.mode ? options.mode : 'paper';
        this.mode = mode;
        this.setData({ mode: mode, loading: true });
        this.loadPaper(options || {});
    },

    loadPaper(options) {
        const page = this;
        const mode = this.mode;
        let task;

        if (mode === 'daily') {
            task = remote.dailyToday().then(function (practice) {
                if (!practice || !practice.examId) {
                    throw new Error('今日练习尚未生成，请联系管理员');
                }
                page.dailyInfo = practice;
                return remote.startExam(practice.examId);
            });
        } else if (mode === 'weekly' || mode === 'weekly_retake') {
            const week = weekly.getWeekInfo(new Date());
            page.weeklyWeekKey = week.weekKey;
            page.weeklyKind = mode === 'weekly_retake' ? 'retake' : 'first';
            task = store.syncExams().then(function () {
                return store.syncRecords();
            }).then(function () {
                const exam = store.findWeeklyExam(week.weekKey);
                if (!exam) throw new Error('本周周考尚未生成');
                return remote.startExam(exam.id);
            });
        } else if (mode === 'wrong' || mode === 'selection') {
            wx.redirectTo({ url: '/pages/practice/practice?mode=' + mode });
            return;
        } else {
            api.toast('请从首页或周考中心进入考试');
            setTimeout(function () { wx.navigateBack(); }, 800);
            return;
        }

        task.then(function (result) {
            if (!result || !result.questions || result.questions.length === 0) {
                throw new Error('试卷没有题目，请联系管理员');
            }
            const questions = result.questions.map(function (item) { return adapter.toExamQuestion(item); });
            const savedMap = {};
            (result.savedAnswers || []).forEach(function (item) {
                savedMap[String(item.questionId)] = item.answerText || '';
            });
            const answers = questions.map(function (question) {
                const raw = savedMap[String(question.questionId)] || '';
                if (!raw) return [];
                return raw.split(',').map(function (id) {
                    for (let i = 0; i < question.options.length; i += 1) {
                        if (String(question.options[i].id) === String(id).trim()) return question.options[i].key;
                    }
                    return null;
                }).filter(function (key) { return !!key; });
            });

            page.recordId = result.recordId;
            page.examInfo = result;
            page.questions = questions;
            page.answers = answers;
            page.currentIndex = 0;
            page.totalSeconds = (result.durationMinutes || 30) * 60;
            page.remaining = result.remainSeconds != null ? result.remainSeconds : page.totalSeconds;
            page.deadline = Date.now() + page.remaining * 1000;
            const isWeekly = mode === 'weekly' || mode === 'weekly_retake';

            let modeHint = result.examTitle || '考试';
            if (mode === 'daily') {
                modeHint = '每日必练 · ' + questions.length + ' 题 · 满分 ' + result.totalScore + ' 分';
            } else if (isWeekly) {
                modeHint = '正式考核 · ' + questions.length + ' 题 · 限时 '
                    + (result.durationMinutes || 45) + ' 分钟 · 严禁切屏';
            }

            wx.setNavigationBarTitle({ title: result.examTitle || '考试' });
            page.setData({
                paperTitle: result.examTitle || '考试',
                modeHint: modeHint,
                questionCount: questions.length,
                favoriteCount: store.getFavoriteList().length,
                isWeekly: isWeekly,
                weeklyKind: page.weeklyKind || '',
                switchLimit: weekly.MAX_SWITCHES,
                antiCheatText: isWeekly ? '切屏 0/' + weekly.MAX_SWITCHES + ' 次 · 超限自动交卷' : '',
                loading: false,
            });
            page.render();
            page.updateTime();
            page.startTimer();
            if (isWeekly) page.setupAntiCheat();
        }).catch(function (error) {
            page.setData({ loading: false });
            api.toast(error.message || '加载试卷失败');
            setTimeout(function () { wx.navigateBack(); }, 1000);
        });
    },

    onUnload() {
        if (this.timer) clearInterval(this.timer);
        this.timer = null;
        this.cleanupAntiCheat();
    },

    // ---------- 周考防作弊 ----------
    setupAntiCheat() {
        const page = this;
        this.switchCount = 0;
        this.lastSwitchAt = 0;
        this.switchViolation = false;
        if (typeof wx.enableAlertBeforeUnload === 'function') {
            wx.enableAlertBeforeUnload({ dialogText: '周考进行中，离开页面将按交卷处理，确定退出吗？' });
        }
        if (typeof wx.onAppHide === 'function') {
            this.appHideHandler = function () { page.onSwitchAway(); };
            wx.onAppHide(this.appHideHandler);
        }
    },

    cleanupAntiCheat() {
        if (this.appHideHandler && typeof wx.offAppHide === 'function') {
            wx.offAppHide(this.appHideHandler);
        }
        this.appHideHandler = null;
        if (typeof wx.disableAlertBeforeUnload === 'function') {
            wx.disableAlertBeforeUnload();
        }
    },

    // onAppHide 与页面 onHide 会同时触发，用 1.5 秒窗口去重，避免一次切屏计两次。
    onSwitchAway() {
        if (!this.data.isWeekly || this.data.submitted) return;
        const now = Date.now();
        if (now - (this.lastSwitchAt || 0) < 1500) return;
        this.lastSwitchAt = now;
        this.switchCount = (this.switchCount || 0) + 1;
        const violation = this.switchCount >= weekly.MAX_SWITCHES;
        this.switchViolation = violation;
        this.setData({
            switchCount: this.switchCount,
            antiCheatText: '切屏 ' + this.switchCount + '/' + weekly.MAX_SWITCHES + ' 次 · '
                + (violation ? '已超限，将自动交卷' : '超限自动交卷'),
        });
    },

    onHide() {
        this.onSwitchAway();
    },

    onShow() {
        if (!this.data.isWeekly || this.data.submitted) return;
        if (this.switchViolation) {
            const page = this;
            wx.showModal({
                title: '切屏次数超限',
                content: '周考期间切屏已达 ' + weekly.MAX_SWITCHES + ' 次，按考场规则自动交卷并记录违规。',
                showCancel: false,
                confirmText: '查看成绩',
                success: function () { page.finish(true, 'switch'); },
            });
            return;
        }
        if (this.switchCount > 0) {
            wx.showToast({ title: '切屏警告 ' + this.switchCount + '/' + weekly.MAX_SWITCHES, icon: 'none' });
        }
    },

    startTimer() {
        const page = this;
        this.timer = setInterval(function () {
            const left = Math.max(0, Math.ceil((page.deadline - Date.now()) / 1000));
            page.remaining = left;
            page.updateTime();
            if (left <= 0) page.finish(true);
        }, 1000);
    },

    updateTime() {
        this.setData({
            timeText: store.formatDuration(this.remaining),
            timeWarning: this.remaining <= 60,
        });
    },

    render() {
        const question = this.questions[this.currentIndex];
        const chosen = this.answers[this.currentIndex] || [];
        const options = question.options.map(function (option) {
            return {
                key: option.key,
                text: option.text,
                selected: chosen.indexOf(option.key) >= 0,
            };
        });
        const cardList = [];
        let answeredCount = 0;
        for (let i = 0; i < this.questions.length; i += 1) {
            const answered = (this.answers[i] || []).length > 0;
            if (answered) answeredCount += 1;
            cardList.push({
                index: i,
                number: i + 1,
                answered: answered,
                active: i === this.currentIndex,
            });
        }
        let typeLabel = '单选题';
        if (question.type === 'multiple') typeLabel = '多选题';
        if (question.type === 'judge') typeLabel = '判断题';

        this.setData({
            currentIndex: this.currentIndex,
            currentNumber: this.currentIndex + 1,
            currentQuestion: {
                stem: question.stem,
                options: options,
                score: question.score,
                point: question.point || '',
                topicLabel: question.topicLabel || '综合考点',
            },
            typeLabel: typeLabel,
            multipleHint: question.type === 'multiple',
            cardList: cardList,
            answeredCount: answeredCount,
            progressPercent: Math.round((answeredCount / this.questions.length) * 100),
            favorited: store.isFavorite(question.questionId || question.id),
        });
    },

    // 收藏 / 取消收藏当前题，收藏题会进入「我的题集」
    favoriteTap() {
        const page = this;
        const question = this.questions[this.currentIndex];
        if (!question) return;
        store.toggleFavorite(question).then(function (nowFavorite) {
            page.setData({
                favorited: nowFavorite,
                favoriteCount: store.getFavoriteList().length,
            });
            api.toast(nowFavorite ? '已加入收藏' : '已取消收藏');
        }).catch(function (error) {
            api.toast(error.message || '操作失败');
        });
    },

    chooseOption(event) {
        if (this.data.submitted) return;
        const key = event.currentTarget.dataset.key;
        const question = this.questions[this.currentIndex];
        const chosen = (this.answers[this.currentIndex] || []).slice();
        if (question.type === 'multiple') {
            const position = chosen.indexOf(key);
            if (position >= 0) chosen.splice(position, 1);
            else chosen.push(key);
        } else {
            this.answers[this.currentIndex] = [key];
            this.render();
            return;
        }
        this.answers[this.currentIndex] = chosen;
        this.render();
    },

    prevQuestion() {
        if (this.currentIndex === 0) return;
        this.currentIndex -= 1;
        this.render();
    },

    nextQuestion() {
        if (this.currentIndex >= this.questions.length - 1) return;
        this.currentIndex += 1;
        this.render();
    },

    jumpTo(event) {
        const index = Number(event.currentTarget.dataset.index);
        if (isNaN(index) || index < 0 || index >= this.questions.length) return;
        this.currentIndex = index;
        this.setData({ cardVisible: false });
        this.render();
    },

    toggleCard() {
        this.setData({ cardVisible: !this.data.cardVisible });
    },

    closeCard() {
        this.setData({ cardVisible: false });
    },

    noop() {},

    submitTap() {
        if (this.data.submitted) return;
        const unanswered = this.questions.length - this.data.answeredCount;
        const tip = this.data.isWeekly
            ? (unanswered > 0
                ? '还有 ' + unanswered + ' 题未作答，确认交卷吗？交卷后系统自动阅卷、实时出分，本周仅此一次机会。'
                : '全部题目已作答，确认交卷吗？交卷后系统自动阅卷、实时出分。')
            : (unanswered > 0
                ? '还有 ' + unanswered + ' 题未作答，确认交卷吗？交卷后立即显示标准答案与专业解析。'
                : '全部题目已作答，确认交卷吗？交卷后立即显示标准答案与专业解析。');
        const page = this;
        wx.showModal({
            title: '确认交卷',
            content: tip,
            confirmText: '交卷',
            cancelText: '继续答题',
            success(result) {
                if (result.confirm) page.finish(false);
            },
        });
    },

    finish(autoSubmitted, violationReason) {
        if (this.data.submitted) return;
        this.setData({ submitted: true, cardVisible: false });
        if (this.timer) clearInterval(this.timer);
        this.timer = null;
        this.cleanupAntiCheat();

        const page = this;
        const answers = [];
        this.questions.forEach(function (question, index) {
            const chosen = page.answers[index] || [];
            const ids = adapter.idsOf(question, chosen);
            answers.push({
                questionId: question.questionId,
                answerText: ids.join(','),
            });
        });

        const reasonText = violationReason === 'switch'
            ? ' · 因切屏超限被强制交卷'
            : (autoSubmitted ? ' · 考试时间到自动交卷' : '');
        wx.showLoading({ title: '交卷中', mask: true });
        remote.submitExam(this.recordId, answers, this.switchCount || 0).then(function () {
            wx.hideLoading();
            wx.showToast({
                title: page.data.isWeekly ? '自动阅卷完成 · 实时出分' : '自动阅卷完成',
                icon: 'none',
            });
            page.recordNotice = reasonText;
            wx.redirectTo({
                url: '/pages/result/result?id=' + page.recordId + '&notice=' + encodeURIComponent(reasonText),
            });
        }).catch(function (error) {
            wx.hideLoading();
            page.setData({ submitted: false });
            api.toast(error.message || '交卷失败，请重试');
        });
    },
});
