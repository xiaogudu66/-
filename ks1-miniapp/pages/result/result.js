const api = require('../../utils/api');

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

function quTypeText(quType) {
  if (quType === 2) return '多选题';
  if (quType === 3) return '判断题';
  return '单选题';
}

Page({
  data: {
    loading: true,
    error: '',
    record: null,
    answers: [],
    passText: '',
    admin: false
  },

  onLoad(options) {
    if (!api.requireLogin()) return;
    const admin = options.admin === '1';
    this.setData({ admin: admin });
    wx.setNavigationBarTitle({ title: admin ? '考生答题详情' : '答题详情' });
    this.load(options.recordId, admin);
  },

  load(recordId, admin) {
    if (!recordId) {
      this.setData({ loading: false, error: '记录不存在' });
      return;
    }
    const url = admin
      ? '/api/v1/admin/records/' + recordId
      : '/api/v1/student/records/' + recordId;
    api.request(url).then(detail => {
      const record = detail.record || {};
      const answers = (detail.answers || []).map(a => {
        const my = a.myAnswer || '';
        return {
          questionId: a.questionId,
          content: a.content,
          typeText: quTypeText(a.quType),
          score: a.score,
          fullScore: a.fullScore,
          isCorrect: a.isCorrect,
          myAnswer: my || '未作答',
          rightAnswer: a.rightAnswer || '',
          analysis: a.analysis || '',
          options: (a.options || []).map((o, oi) => {
            const label = LETTERS.charAt(oi);
            return {
              label: label,
              text: o.optionText,
              right: o.isRight === 1,
              mine: my.indexOf(label) >= 0
            };
          })
        };
      });
      record.costText = Math.round((record.costSeconds || 0) / 60);
      this.setData({
        record: record,
        answers: answers,
        passText: record.status !== 1
          ? '进行中'
          : (record.score >= (record.passScore || 60) ? '及格' : '不及格'),
        loading: false
      });
    }).catch(err => {
      this.setData({ loading: false, error: err.message });
    });
  }
});
