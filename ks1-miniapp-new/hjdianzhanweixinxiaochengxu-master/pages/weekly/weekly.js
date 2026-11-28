const weekly = require('../../utils/weekly');
const store = require('../../utils/store');
const auth = require('../../utils/auth');
const api = require('../../utils/api');

Page({
    data: {
        weekKey: '',
        weekLabel: '',
        dayLabel: '',
        isOpen: false,
        openText: '',
        titleText: '',
        statusTag: '',
        statusText: '',
        canStart: false,
        canRetake: false,
        buttonText: '查看规则与记录',
        headline: '',
        firstText: '',
        retakeText: '',
        rules: [],
        ratio: [],
        typeSummary: '',
        ratioNote: '',
        history: [],
        records: [],
        hasRecords: false,
        stats: { participated: 0, passed: 0, failures: 0, pendingHandle: 0 },
        canHandleLedger: false,
        canViewLedger: false,
        roleName: '普通员工',
        loading: true,
    },

    onShow() {
        if (!api.requireLogin()) return;
        this.refresh();
    },

    refresh() {
        const page = this;
        page.setData({ loading: true });
        store.syncAll().then(function () {
            page.render();
        }).catch(function (error) {
            page.setData({ loading: false });
            api.toast(error.message || '加载失败');
        });
    },

    render() {
        const info = weekly.getWeekInfo(new Date());
        const status = store.getWeeklyStatus(info.weekKey);
        const exists = !!status.examId;
        const rules = weekly.getRules().map(function (rule, index) {
            return { no: index + 1, title: rule.title, text: rule.text };
        });
        const records = store.getWeeklyRecordList();
        const stats = store.getWeeklyStats();
        const role = auth.getRoleInfo();
        const isOpen = info.isOpen && exists && status.canStart;

        let titleText = exists ? (info.isOpen ? '本周周考已开放' : '本周周考已生成') : '本周周考入口未开放';
        if (status.status === 'passed') titleText = '本周考核已合格';
        if (status.status === 'retake_passed') titleText = '补考合格，考核通过';
        if (status.status === 'retake_failed') titleText = '补考未通过 · 已记录';

        let buttonText = '查看规则与记录';
        if (info.isOpen && status.canRetake) buttonText = '参加当日补考（1 次机会）';
        else if (info.isOpen && status.canStart) buttonText = '开始本周周考';
        else if (status.first) buttonText = '本周考核已完成';

        this.setData({
            weekKey: info.weekKey,
            weekLabel: info.label,
            dayLabel: info.dayLabel,
            isOpen: isOpen,
            openText: exists ? info.openText : '本周周考暂未生成，请联系管理员',
            titleText: titleText,
            statusTag: status.statusTag,
            statusText: status.statusText,
            canStart: status.canStart,
            canRetake: status.canRetake,
            buttonText: buttonText,
            headline: exists
                ? (status.questionCount + ' 题 · 限时 ' + status.durationMinutes + ' 分钟 · '
                    + status.passScore + ' 分合格 · 当日可补考')
                : '周考由管理员按规则生成，每周日开放，及格线以考试配置为准',
            firstText: status.first ? status.first.score + ' 分' : '未考',
            retakeText: status.retake ? status.retake.score + ' 分' : '未补考',
            rules: rules,
            ratio: weekly.getRatio(),
            typeSummary: '',
            ratioNote: exists
                ? ('共 ' + status.questionCount + ' 题 · 满分 ' + status.totalScore + ' 分 · 限时 '
                    + status.durationMinutes + ' 分钟 · ' + status.passScore + ' 分合格')
                : '',
            history: store.getWeeklyHistory(),
            records: records,
            hasRecords: records.length > 0,
            stats: stats,
            canHandleLedger: auth.can('manageSystem'),
            canViewLedger: auth.can('viewLedger'),
            roleName: role.name,
            loading: false,
        });
    },

    startTap() {
        if (this.data.canRetake) {
            wx.navigateTo({ url: '/pages/exam/exam?mode=weekly_retake' });
            return;
        }
        if (this.data.canStart) {
            if (!this.data.isOpen) {
                wx.showModal({
                    title: '周考入口未开放',
                    content: '周考固定每周日 00:00–24:00 开放，' + this.data.openText
                        + '。当前仅可查看规则、组卷结构与历次考核记录。',
                    showCancel: false,
                    confirmText: '知道了',
                });
                return;
            }
            wx.navigateTo({ url: '/pages/exam/exam?mode=weekly' });
            return;
        }
        if (this.data.isOpen) {
            api.toast('本周考核已完成');
            return;
        }
        wx.showModal({
            title: '周考入口未开放',
            content: '周考固定每周日 00:00–24:00 开放，' + this.data.openText
                + '。当前仅可查看规则、组卷结构与历次考核记录。',
            showCancel: false,
            confirmText: '知道了',
        });
    },

    openRecord(event) {
        const id = event.currentTarget.dataset.id;
        if (!id) {
            api.toast('该次成绩记录不可查看');
            return;
        }
        wx.navigateTo({ url: '/pages/result/result?id=' + id });
    },

    goAdmin() {
        wx.navigateTo({ url: '/pages/admin/admin' });
    },

    goNotice() {
        wx.navigateTo({ url: '/pages/notice/notice' });
    },

    goHome() {
        wx.switchTab({ url: '/pages/index/index' });
    },
});
