const store = require('../../utils/store');
const adapter = require('../../utils/adapter');
const remote = require('../../utils/remote');
const api = require('../../utils/api');

// 逐题练习：题目来自后端题库练习接口，选完即由后端判定并返回标准答案与解析。
Page({
    data: {
        title: '题库刷题',
        scopeLabel: '本题库',
        subtitle: '',
        mode: 'topic',
        isTopicMode: true,
        drillKey: '',
        round: 1,
        questionCount: 0,
        currentIndex: 0,
        currentNumber: 1,
        currentQuestion: null,
        typeLabel: '单选题',
        pointText: '',
        hasAnswer: false,
        isCorrect: false,
        feedbackTitle: '',
        feedbackClassName: 'feedback',
        yourAnswerText: '',
        rightAnswerText: '',
        explanationText: '',
        showConfirm: false,
        multipleHint: false,
        favorited: false,
        favoriteCount: 0,
        answeredCount: 0,
        correctCount: 0,
        wrongCount: 0,
        progressPercent: 0,
        accuracy: 0,
        finished: false,
        summaryText: '',
        cardVisible: false,
        cardList: [],
        canPrev: false,
        canNext: true,
        loading: true,
    },

    onLoad(options) {
        if (!api.requireLogin()) return;
        const mode = options && options.mode ? options.mode : 'topic';
        this.mode = mode;
        wx.setNavigationBarTitle({ title: '逐题练习' });
        this.loadQuestions(options || {});
    },

    loadQuestions(options) {
        const page = this;
        const mode = this.mode;
        let task;
        let title = '题库刷题';
        let subtitle = '';
        let scopeLabel = '本题库';
        let drillKey = '';

        if (mode === 'wrong') {
            title = '错题重练';
            subtitle = '答对后自动移出错题本';
            scopeLabel = '本批错题';
            drillKey = 'wrong';
            task = remote.wrongPractice(200).then(function (rows) {
                return (rows || []).map(function (item) { return adapter.toPracticeQuestion(item); });
            });
        } else if (mode === 'favorite') {
            title = '收藏题练习';
            subtitle = '按收藏顺序逐题练习';
            scopeLabel = '本批收藏';
            drillKey = 'favorite';
            task = remote.favoritePractice(200).then(function (rows) {
                return (rows || []).map(function (item) { return adapter.toPracticeQuestion(item); });
            });
        } else if (mode === 'selection') {
            const selection = store.getPracticeSelection();
            const pool = store.getWrongList().concat(store.getFavoriteList());
            const questions = selection.ids.map(function (id) {
                const target = String(id);
                for (let i = 0; i < pool.length; i += 1) {
                    const question = pool[i].question;
                    if (String(question.questionId || question.id) === target) return question;
                }
                return null;
            }).filter(function (item) { return !!item; });
            title = '个人题集刷题';
            subtitle = '按当前筛选的题目逐题练习';
            scopeLabel = '本题集';
            drillKey = 'selection:' + (selection.source || 'wrong') + ':' + (selection.topic || 'all');
            task = Promise.resolve(questions);
        } else {
            const categoryId = options.topic || options.categoryId || '';
            drillKey = 'topic:' + (categoryId || 'all');
            task = remote.startPractice(categoryId || undefined, 999).then(function (rows) {
                return (rows || []).map(function (item) { return adapter.toPracticeQuestion(item); });
            });
        }

        task.then(function (questions) {
            if (!questions || questions.length === 0) {
                page.setData({ loading: false });
                api.toast('暂无可练习的题目');
                setTimeout(function () { wx.navigateBack(); }, 800);
                return;
            }
            if (mode === 'topic') {
                const paper = require('../../utils/question-bank').getPaper(options.topic);
                if (paper) {
                    title = paper.title;
                    subtitle = paper.subtitle + ' · 共 ' + questions.length + ' 题 · 逐题解析';
                } else {
                    title = '全部题目';
                    subtitle = '共 ' + questions.length + ' 题 · 逐题解析';
                }
            }
            page.questions = questions;
            page.questionIds = questions.map(function (q) { return q.id; });
            page.drillKey = drillKey;
            page.draft = questions.map(function () { return []; });
            const saved = store.getDrill(drillKey);
            page.answers = page.questionIds.map(function (id) { return saved.answers[id] || null; });
            const summary = store.getDrillSummary(drillKey, page.questionIds);
            page.currentIndex = summary.index;
            page.round = summary.round;

            wx.setNavigationBarTitle({ title: title });
            page.setData({
                title: title,
                scopeLabel: scopeLabel,
                subtitle: subtitle,
                mode: mode,
                isTopicMode: mode === 'topic',
                drillKey: drillKey,
                round: page.round,
                questionCount: questions.length,
                favoriteCount: store.getFavoriteList().length,
                loading: false,
            });
            page.render();
        }).catch(function (error) {
            page.setData({ loading: false });
            api.toast(error.message || '加载题目失败');
            setTimeout(function () { wx.navigateBack(); }, 800);
        });
    },

    render() {
        const index = this.currentIndex;
        const question = this.questions[index];
        if (!question) return;
        const answer = this.answers[index] || null;
        const draft = this.draft[index] || [];
        const rightKeys = question.answer || [];

        const options = question.options.map(function (option) {
            let state = '';
            if (answer) {
                if (rightKeys.length === 0) {
                    // 重新进入页面时后端不会再下发答案，只标出上次的选择
                    state = answer.chosen.indexOf(option.key) >= 0 ? 'picked' : 'dim';
                } else if (rightKeys.indexOf(option.key) >= 0) state = 'right';
                else if (answer.chosen.indexOf(option.key) >= 0) state = 'wrong';
                else state = 'dim';
            } else if (draft.indexOf(option.key) >= 0) {
                state = 'picked';
            }
            return {
                key: option.key,
                text: option.text,
                className: 'option' + (state ? ' option-' + state : ''),
            };
        });

        let typeLabel = '单选题';
        if (question.type === 'multiple') typeLabel = '多选题';
        if (question.type === 'judge') typeLabel = '判断题';

        const cardList = [];
        let answeredCount = 0;
        let correctCount = 0;
        for (let i = 0; i < this.questions.length; i += 1) {
            const item = this.answers[i];
            let className = 'sheet-cell';
            if (item) {
                answeredCount += 1;
                if (item.correct) {
                    correctCount += 1;
                    className = 'sheet-cell sheet-cell-right';
                } else {
                    className = 'sheet-cell sheet-cell-wrong';
                }
            }
            if (i === index) className += ' sheet-cell-active';
            cardList.push({ index: i, number: i + 1, className: className });
        }

        const total = this.questions.length;
        const wrongCount = answeredCount - correctCount;
        const accuracy = answeredCount > 0 ? Math.round((correctCount / answeredCount) * 100) : 0;
        const topicLabel = question.topicLabel || '综合考点';

        this.setData({
            currentIndex: index,
            currentNumber: index + 1,
            canPrev: index > 0,
            canNext: index < total - 1,
            currentQuestion: { stem: question.stem, options: options },
            typeLabel: typeLabel,
            pointText: question.point ? topicLabel + ' · ' + question.point : topicLabel,
            hasAnswer: !!answer,
            isCorrect: !!answer && answer.correct,
            feedbackTitle: answer ? (answer.correct ? '回答正确' : '回答错误') : '',
            feedbackClassName: answer
                ? (answer.correct ? 'feedback feedback-right' : 'feedback feedback-wrong')
                : 'feedback',
            yourAnswerText: answer ? adapter.answerText(question, answer.chosen) : '',
            rightAnswerText: adapter.answerText(question, rightKeys),
            explanationText: question.explanation || '本题暂无解析，请以标准答案为准。',
            showConfirm: !answer && question.type === 'multiple' && draft.length > 0,
            multipleHint: !answer && question.type === 'multiple',
            favorited: store.isFavorite(question.questionId || question.id),
            favoriteCount: store.getFavoriteList().length,
            cardList: cardList,
            answeredCount: answeredCount,
            correctCount: correctCount,
            wrongCount: wrongCount,
            progressPercent: Math.round((answeredCount / total) * 100),
            accuracy: accuracy,
            finished: answeredCount >= total,
            summaryText: '共 ' + total + ' 题 · 答对 ' + correctCount + ' · 答错 ' + wrongCount + ' · 正确率 ' + accuracy + '%',
        });
    },

    chooseOption(event) {
        if (this.data.hasAnswer) return;
        const key = event.currentTarget.dataset.key;
        const question = this.questions[this.currentIndex];
        if (question.type === 'multiple') {
            const draft = (this.draft[this.currentIndex] || []).slice();
            const position = draft.indexOf(key);
            if (position >= 0) draft.splice(position, 1);
            else draft.push(key);
            this.draft[this.currentIndex] = draft;
            this.render();
            return;
        }
        this.commit([key]);
    },

    confirmMultiple() {
        const draft = this.draft[this.currentIndex] || [];
        if (draft.length === 0) {
            wx.showToast({ title: '请先选择答案', icon: 'none' });
            return;
        }
        this.commit(draft.slice());
    },

    commit(chosen) {
        const page = this;
        const index = this.currentIndex;
        const question = this.questions[index];
        if (!question || this.committing) return;
        this.committing = true;
        wx.showLoading({ title: '判题中', mask: true });
        const mode = this.mode;
        let task;
        if (mode === 'wrong' || mode === 'favorite') {
            // 错题/收藏专项：用后端批量判题接口，答对后自动移出对应题集
            const payload = [{
                questionId: question.questionId,
                answerText: adapter.idsOf(question, chosen).join(','),
            }];
            task = (mode === 'wrong' ? remote.checkWrong(payload) : remote.checkFavorite(payload))
                .then(function (result) {
                    const item = (result && result.items && result.items[0]) || null;
                    if (!item) throw new Error('判题失败');
                    return {
                        isCorrect: item.isCorrect === 1,
                        rightAnswer: item.rightAnswer || '',
                        analysis: item.analysis || '',
                        options: item.options || [],
                    };
                });
        } else {
            task = remote.checkPractice(question.questionId, chosen.join(''));
        }
        task.then(function (result) {
            wx.hideLoading();
            const options = adapter.mapOptions(result.options);
            const rightKeys = String(result.rightAnswer || '').replace(/[^A-Za-z]/g, '').split('')
                .filter(function (key) { return !!key; });
            question.options = options;
            question.answer = rightKeys;
            question.explanation = result.analysis || '';
            page.answers[index] = { chosen: chosen.slice(), correct: !!result.isCorrect };
            store.recordDrillAnswer(page.drillKey, question, chosen, !!result.isCorrect);
            store.saveDrillCursor(page.drillKey, index);
            page.committing = false;
            page.render();
            store.syncWrong();
            store.syncFavorites();
        }).catch(function (error) {
            wx.hideLoading();
            page.committing = false;
            api.toast(error.message || '判题失败');
        });
    },

    redoCurrent() {
        const index = this.currentIndex;
        const question = this.questions[index];
        this.answers[index] = null;
        this.draft[index] = [];
        store.clearDrillAnswer(this.drillKey, question.id);
        this.render();
        wx.showToast({ title: '本题已重置', icon: 'none' });
    },

    goToIndex(index) {
        if (isNaN(index) || index < 0 || index >= this.questions.length) return;
        this.currentIndex = index;
        store.saveDrillCursor(this.drillKey, index);
        this.setData({ cardVisible: false });
        this.render();
    },

    prevQuestion() {
        this.goToIndex(this.currentIndex - 1);
    },

    nextQuestion() {
        this.goToIndex(this.currentIndex + 1);
    },

    jumpTo(event) {
        this.goToIndex(Number(event.currentTarget.dataset.index));
    },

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

    toggleCard() {
        this.setData({ cardVisible: !this.data.cardVisible });
    },

    closeCard() {
        this.setData({ cardVisible: false });
    },

    noop() {},

    restart() {
        const page = this;
        wx.showModal({
            title: '重刷' + this.data.scopeLabel,
            content: '将清空本轮逐题作答进度，从第一题重新开始；错题本与收藏题会保留。',
            confirmText: '重新开始',
            success(result) {
                if (!result.confirm) return;
                store.resetDrill(page.drillKey);
                page.answers = page.questionIds.map(function () { return null; });
                page.draft = page.questionIds.map(function () { return []; });
                page.currentIndex = 0;
                page.round = store.getDrill(page.drillKey).round;
                page.setData({ round: page.round, cardVisible: false });
                page.render();
                wx.showToast({ title: '已重新开始', icon: 'none' });
            },
        });
    },

    // 只刷本轮做错的题，进入个人题集刷题模式，可反复练
    practiceWrongOnly() {
        const ids = [];
        for (let i = 0; i < this.questions.length; i += 1) {
            const answer = this.answers[i];
            if (answer && !answer.correct) ids.push(this.questions[i].id);
        }
        if (ids.length === 0) {
            wx.showToast({ title: '本轮没有错题', icon: 'none' });
            return;
        }
        store.setPracticeSelection(ids, { source: 'drill', topic: this.drillKey });
        wx.redirectTo({ url: '/pages/practice/practice?mode=selection' });
    },

    goCollection() {
        wx.navigateTo({ url: '/pages/wrong/wrong' });
    },

    goHome() {
        wx.reLaunch({ url: '/pages/index/index' });
    },
});
