const questionBank = require('../../utils/question-bank');
const weekly = require('../../utils/weekly');
const store = require('../../utils/store');
const auth = require('../../utils/auth');
const notice = require('../../utils/notice');
const offline = require('../../utils/offline');
const api = require('../../utils/api');

Page({
    data: {
        nickname: '考生',
        stats: {
            attempts: 0,
            avgScore: 0,
            bestScore: 0,
            accuracy: 0,
            wrongCount: 0,
            favoriteCount: 0,
            dailyDone: 0,
            dailyStreak: 0,
            drillAnswered: 0,
            drillAccuracy: 0,
        },
        papers: [],
        dailyInfo: null,
        mustDoFirst: false,
        toolSummary: '',
        totalQuestionCount: 0,
        weeklyInfo: null,
        roleInfo: { name: '普通员工', permissionCount: 6, isManager: false },
        noticeSummary: { total: 0, unread: 0, urgent: 0, text: '' },
        offlineText: '离线题库未缓存',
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
        Promise.all([
            store.syncAll(),
            questionBank.load(),
            store.syncNotices(),
        ]).then(function () {
            page.render();
            notice.syncTabBarBadge();
        }).catch(function (error) {
            page.setData({ loading: false });
            api.toast(error.message || '加载失败');
        });
    },

    render() {
        const profile = store.getProfile();
        const stats = store.getStats();
        const dailyInfo = this.buildDailyInfo();

        const papers = questionBank.PAPERS.map(function (paper) {
            const drill = store.getDrill(paper.id);
            const answered = Object.keys(drill.answers || {}).length;
            const correct = Object.keys(drill.answers || {}).filter(function (key) {
                return drill.answers[key] && drill.answers[key].correct;
            }).length;
            const total = paper.questionCount || 0;
            const percent = total > 0 ? Math.round((answered / total) * 100) : 0;
            const accuracy = answered > 0 ? Math.round((correct / answered) * 100) : 0;
            const finished = total > 0 && answered >= total;
            return {
                id: paper.id,
                indexText: paper.indexText,
                title: paper.title,
                subtitle: paper.subtitle,
                badge: paper.badge,
                questionCount: total,
                drillDone: answered,
                drillCorrect: correct,
                drillPercent: Math.min(100, percent),
                drillFinished: finished,
                drillText: answered > 0
                    ? '已刷 ' + answered + ' 题 · 本轮正确率 ' + accuracy + '%'
                    : '共 ' + total + ' 题，尚未开始',
                progressText: finished
                    ? '本轮已刷完，可反复巩固'
                    : (answered > 0 ? '随时续刷 · 题目实时来自后端' : '共 ' + total + ' 题 · 随时开始'),
                drillButtonText: finished ? '再刷一遍' : (answered > 0 ? '继续刷题' : '全部刷题'),
            };
        });

        this.setData({
            nickname: profile.nickname,
            stats: stats,
            papers: papers,
            dailyInfo: dailyInfo,
            mustDoFirst: !!(dailyInfo && dailyInfo.required && !dailyInfo.done),
            toolSummary: '错题 ' + stats.wrongCount + ' · 收藏 ' + stats.favoriteCount,
            totalQuestionCount: questionBank.totalQuestionCount(),
            weeklyInfo: this.buildWeeklyInfo(),
            roleInfo: auth.getRoleInfo(),
            noticeSummary: notice.getSummary(new Date()),
            offlineText: offline.getStats().coverageText,
            loading: false,
        });
    },

    buildDailyInfo() {
        const practice = store.getDailyInfo();
        if (!practice) return null;
        const calendar = dailyCalendar(practice.dateKey);
        const done = practice.completed;
        return {
            dateKey: practice.dateKey,
            shortDate: calendar.shortDate,
            dayLabel: calendar.dayLabel,
            reason: practice.required ? '工作日 · 今日必练' : '节假日 · 自愿练习',
            required: practice.required,
            done: done,
            score: practice.bestScore || 0,
            questionCount: practice.questionCount,
            totalScore: practice.totalScore,
            minutes: practice.minutes,
            topicCount: 0,
            topicSummary: '',
            calendarNote: '',
            tagText: practice.required ? '工作日必做' : '节假日自愿',
            titleText: done ? '今日练习已完成' : '今日必练 · ' + practice.questionCount + ' 题',
            statusText: done
                ? '本次 ' + practice.bestScore + ' 分 · 可反复练习巩固'
                : (practice.required ? '今日尚未完成，请先完成练习' : '假期不强制，可随时练习'),
            buttonText: done ? '再练一次' : '开始练习',
        };
    },

    buildWeeklyInfo() {
        const week = weekly.getWeekInfo(new Date());
        const status = store.getWeeklyStatus(week.weekKey);
        const exists = !!status.examId;
        const buttonText = !exists
            ? '查看规则与记录'
            : (status.canRetake ? '去补考' : (status.canStart ? '进入周考' : '查看记录'));
        return {
            weekKey: week.weekKey,
            weekLabel: week.label,
            dayLabel: week.dayLabel,
            isOpen: week.isOpen && exists,
            openText: exists ? week.openText : '本周周考暂未生成',
            statusTag: status.statusTag,
            statusText: status.statusText,
            titleText: exists ? (week.isOpen ? '本周周考已开放' : '本周周考已生成') : '本周周考未开放',
            buttonText: buttonText,
            summary: exists
                ? (status.questionCount + ' 题 · 限时 ' + status.durationMinutes + ' 分钟 · '
                    + status.passScore + ' 分合格 · 切屏限制与自动阅卷')
                : '周考由管理员按规则生成，每周日开放，及格线以考试配置为准',
        };
    },

    startDaily() {
        if (!this.data.dailyInfo) {
            api.toast('今日练习尚未生成');
            return;
        }
        wx.navigateTo({ url: '/pages/exam/exam?mode=daily' });
    },

    goWeekly() {
        wx.navigateTo({ url: '/pages/weekly/weekly' });
    },

    goNotice() {
        wx.navigateTo({ url: '/pages/notice/notice' });
    },

    goOffline() {
        wx.navigateTo({ url: '/pages/offline/offline' });
    },

    goAdmin() {
        if (!auth.can('viewLedger')) {
            auth.requirePermission('viewLedger');
            return;
        }
        wx.navigateTo({ url: '/pages/admin/admin' });
    },

    openWithDailyGuard(url) {
        if (!this.data.mustDoFirst) {
            wx.navigateTo({ url: url });
            return;
        }
        wx.showModal({
            title: '先完成今日必练',
            content: '今日为工作日，需先完成推送给全员的每日练习题。完成后即可自由刷各题库。',
            confirmText: '去完成',
            cancelText: '仍要浏览',
            success(result) {
                wx.navigateTo({
                    url: result.confirm ? '/pages/exam/exam?mode=daily' : url,
                });
            },
        });
    },

    startDrill(event) {
        const topicId = event.currentTarget.dataset.id;
        this.openWithDailyGuard('/pages/practice/practice?topic=' + topicId);
    },

    goRank() {
        wx.switchTab({ url: '/pages/rank/rank' });
    },

    goWrong() {
        wx.navigateTo({ url: '/pages/wrong/wrong' });
    },

    goProfile() {
        wx.switchTab({ url: '/pages/profile/profile' });
    },
});

function dailyCalendar(dateKey) {
    const weeklyDay = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
    const parts = String(dateKey || '').split('-');
    if (parts.length < 3) return { shortDate: '', dayLabel: '' };
    const date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    return {
        shortDate: Number(parts[1]) + '月' + Number(parts[2]) + '日',
        dayLabel: weeklyDay[date.getDay()],
    };
}
