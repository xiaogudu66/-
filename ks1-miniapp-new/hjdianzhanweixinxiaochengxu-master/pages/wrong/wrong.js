const store = require('../../utils/store');
const adapter = require('../../utils/adapter');
const api = require('../../utils/api');

Page({
    data: {
        tab: 'wrong',
        topic: 'all',
        list: [],
        topics: [],
        hasData: false,
        wrongCount: 0,
        favoriteCount: 0,
        summaryText: '',
        practiceText: '逐题刷题',
        emptyTitle: '',
        emptyDesc: '',
        loading: true,
    },

    onShow() {
        if (!api.requireLogin()) return;
        this.refresh();
    },

    onPullDownRefresh() {
        this.refresh();
        wx.stopPullDownRefresh();
    },

    refresh() {
        const page = this;
        page.setData({ loading: true });
        Promise.all([store.syncWrong(), store.syncFavorites()]).then(function () {
            page.render();
        }).catch(function (error) {
            page.setData({ loading: false });
            api.toast(error.message || '加载失败');
        });
    },

    currentEntries() {
        const entries = this.data.tab === 'favorite'
            ? store.getFavoriteList()
            : store.getWrongList();
        const topic = this.data.topic;
        if (topic === 'all') return entries;
        return entries.filter(function (entry) {
            return String(entry.question.topic || '') === topic;
        });
    },

    render() {
        const allEntries = this.data.tab === 'favorite'
            ? store.getFavoriteList()
            : store.getWrongList();
        const wrongCount = store.getWrongList().length;
        const favoriteCount = store.getFavoriteList().length;
        const isFavoriteTab = this.data.tab === 'favorite';

        // 考点筛选条：按题目所属题库分类聚合
        const counts = {};
        allEntries.forEach(function (entry) {
            const key = String(entry.question.topic || '');
            if (!key) return;
            counts[key] = (counts[key] || 0) + 1;
        });
        const topics = [{ id: 'all', label: '全部 ' + allEntries.length, active: this.data.topic === 'all' }];
        Object.keys(counts).forEach(function (key) {
            topics.push({
                id: key,
                label: key + ' ' + counts[key],
                active: String(this.data.topic) === key,
            });
        }, this);

        const current = this.currentEntries();
        const list = current.map(function (entry) {
            const question = entry.question;
            return {
                questionId: question.questionId || Number(question.id),
                stem: question.stem || '',
                badgeText: isFavoriteTab ? '已收藏' : '错 ' + (entry.count || 1) + ' 次',
                isWrong: !isFavoriteTab,
                yourAnswerText: isFavoriteTab ? '' : adapter.answerText(question, entry.lastChosen),
                rightAnswerText: adapter.answerText(question, question.answer),
                explanation: question.explanation || '本题暂无解析，请以标准答案为准。',
                pointText: question.topicLabel || '综合考点',
                favorited: store.isFavorite(question.questionId || question.id),
            };
        });

        this.setData({
            list: list,
            topics: topics,
            hasData: list.length > 0,
            wrongCount: wrongCount,
            favoriteCount: favoriteCount,
            summaryText: '错题 ' + wrongCount + ' · 收藏 ' + favoriteCount + ' · 当前 ' + list.length + ' 题',
            practiceText: '逐题刷题（' + list.length + ' 题）',
            emptyTitle: isFavoriteTab ? '还没有收藏题' : '目前没有错题',
            emptyDesc: isFavoriteTab
                ? '刷题或考试时点星标即可收藏，收藏题会保存到后端，支持按题库全部逐题刷。'
                : '答错的题会自动收进错题本，再次答对后自动移出。',
            loading: false,
        });
    },

    switchTab(event) {
        const tab = event.currentTarget.dataset.tab;
        if (tab !== 'wrong' && tab !== 'favorite') return;
        this.setData({ tab: tab, topic: 'all' });
        this.render();
    },

    switchTopic(event) {
        const topic = event.currentTarget.dataset.topic;
        this.setData({ topic: topic });
        this.render();
    },

    // 按当前「题集 + 考点」筛选结果进入逐题刷题，可反复练习
    practice() {
        if (!this.data.hasData) {
            api.toast('当前没有可练习的题目');
            return;
        }
        const tab = this.data.tab;
        const topic = this.data.topic;
        if (topic === 'all') {
            // 整本练习：走后端专项接口，答对后自动移出错题本/收藏夹
            wx.navigateTo({ url: '/pages/practice/practice?mode=' + (tab === 'favorite' ? 'favorite' : 'wrong') });
            return;
        }
        const ids = this.currentEntries().map(function (entry) {
            return entry.question.questionId || Number(entry.question.id);
        }).filter(function (id) { return !!id; });
        if (ids.length === 0) {
            api.toast('当前没有可练习的题目');
            return;
        }
        store.setPracticeSelection(ids, { source: this.data.tab, topic: this.data.topic });
        wx.navigateTo({ url: '/pages/practice/practice?mode=selection' });
    },

    toggleFavorite(event) {
        const page = this;
        const id = event.currentTarget.dataset.id;
        const entries = this.currentEntries();
        let question = null;
        for (let i = 0; i < entries.length; i += 1) {
            const target = entries[i].question;
            if (String(target.questionId || target.id) === String(id)) question = target;
        }
        if (!question) return;
        store.toggleFavorite(question).then(function (nowFavorite) {
            page.refresh();
            api.toast(nowFavorite ? '已加入收藏' : '已取消收藏');
        }).catch(function (error) {
            api.toast(error.message || '操作失败');
        });
    },

    removeItem(event) {
        const page = this;
        const questionId = event.currentTarget.dataset.id;
        const tab = this.data.tab;
        let task;
        if (tab === 'favorite') {
            task = store.removeFavorite(questionId);
        } else {
            let wrongId = null;
            store.getWrongList().forEach(function (entry) {
                if (String(entry.question.questionId || entry.question.id) === String(questionId)) wrongId = entry.id;
            });
            task = wrongId ? store.removeWrong(wrongId) : Promise.resolve();
        }
        task.then(function () {
            page.refresh();
            api.toast('已移除');
        }).catch(function (error) {
            api.toast(error.message || '移除失败');
        });
    },

    clearAll() {
        const tab = this.data.tab;
        const page = this;
        wx.showModal({
            title: tab === 'favorite' ? '清空收藏题' : '清空错题本',
            content: '将移除当前题集的全部记录，此操作不可恢复。',
            confirmText: '清空',
            success(result) {
                if (!result.confirm) return;
                const task = tab === 'favorite' ? store.clearFavorite() : store.clearWrong();
                task.then(function () {
                    page.refresh();
                    api.toast('已清空');
                }).catch(function (error) {
                    api.toast(error.message || '清空失败');
                });
            },
        });
    },

    goHome() {
        wx.switchTab({ url: '/pages/index/index' });
    },
});
