const api = require('../../utils/api');

Page({
  data: {
    today: null,
    history: [],
    loading: true
  },

  onShow() {
    if (!api.requireLogin()) return;
    this.load();
  },

  onPullDownRefresh() {
    this.load();
    wx.stopPullDownRefresh();
  },

  load() {
    this.setData({ loading: true });
    Promise.all([
      api.request('/api/v1/student/daily-practice/today'),
      api.request('/api/v1/student/daily-practice/history?days=30')
    ]).then(results => {
      const todayStr = api.todayStr();
      const history = (results[1] || []).map(item => Object.assign({}, item, {
        completedText: item.completed ? '已完成' : '未完成',
        dateText: item.practiceDate || '',
        isToday: item.practiceDate === todayStr,
        canView: !!(item.lastRecordId && item.completed)
      }));
      this.setData({
        today: results[0] || null,
        history: history
      });
    }).catch(err => {
      api.toast(err.message);
    }).then(() => {
      this.setData({ loading: false });
    });
  },

  startPractice() {
    const today = this.data.today;
    if (!today || !today.examId) return;
    wx.navigateTo({
      url: '/pages/quiz/quiz?mode=daily&examId=' + today.examId + '&title=' + encodeURIComponent(today.title || '每日练习')
    });
  },

  openHistory(e) {
    const examId = e.currentTarget.dataset.examid;
    if (!examId) return;
    wx.navigateTo({
      url: '/pages/quiz/quiz?mode=daily&examId=' + examId + '&title=' + encodeURIComponent('每日练习')
    });
  },

  openRecord(e) {
    const recordId = e.currentTarget.dataset.recordid;
    if (!recordId) return;
    wx.navigateTo({ url: '/pages/result/result?recordId=' + recordId });
  }
});
