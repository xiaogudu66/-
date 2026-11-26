const api = require('../../utils/api');

Page({
  data: {
    exams: [],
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
    api.request('/api/v1/student/exams').then(list => {
      const exams = (list || []).map(item => Object.assign({}, item, {
        timeText: api.fmtTime(item.startAt) + ' 至 ' + api.fmtTime(item.endAt)
      }));
      this.setData({ exams: exams });
    }).catch(err => {
      api.toast(err.message);
    }).then(() => {
      this.setData({ loading: false });
    });
  },

  startExam(e) {
    const examId = e.currentTarget.dataset.id;
    const title = e.currentTarget.dataset.title || '考试';
    wx.navigateTo({
      url: '/pages/quiz/quiz?mode=exam&examId=' + examId + '&title=' + encodeURIComponent(title)
    });
  }
});
