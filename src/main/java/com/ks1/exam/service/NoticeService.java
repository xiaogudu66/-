package com.ks1.exam.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.ks1.exam.common.BizException;
import com.ks1.exam.common.LoginUser;
import com.ks1.exam.common.PageResult;
import com.ks1.exam.common.UserContext;
import com.ks1.exam.domain.entity.Entities;
import com.ks1.exam.domain.mapper.NoticeMapper;
import com.ks1.exam.dto.ConfigDtos;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

import java.time.LocalDateTime;
import java.util.List;

/**
 * 通知公告：超级管理员一键发布学习提醒、考核通知，小程序首页展示。
 */
@Service
@RequiredArgsConstructor
public class NoticeService {

    private final NoticeMapper noticeMapper;

    /** 学员端：已发布的最新公告 */
    public List<ConfigDtos.NoticeRow> latest(Integer limit) {
        int size = limit == null || limit < 1 ? 5 : Math.min(limit, 20);
        return noticeMapper.selectList(new LambdaQueryWrapper<Entities.Notice>()
                        .eq(Entities.Notice::getStatus, 1)
                        .orderByDesc(Entities.Notice::getId)
                        .last("limit " + size))
                .stream()
                .map(this::toRow)
                .toList();
    }

    public PageResult<ConfigDtos.NoticeRow> page(Integer status, long pageNo, long pageSize) {
        LambdaQueryWrapper<Entities.Notice> wrapper = new LambdaQueryWrapper<>();
        if (status != null) {
            wrapper.eq(Entities.Notice::getStatus, status);
        }
        wrapper.orderByDesc(Entities.Notice::getId);
        Page<Entities.Notice> result = noticeMapper.selectPage(new Page<>(pageNo, pageSize), wrapper);
        return new PageResult<>(result.getTotal(), result.getRecords().stream().map(this::toRow).toList());
    }

    public Long save(Long id, ConfigDtos.SaveNoticeRequest request) {
        if (request == null || !StringUtils.hasText(request.getTitle())) {
            throw new BizException("请填写公告标题");
        }
        if (!StringUtils.hasText(request.getContent())) {
            throw new BizException("请填写公告内容");
        }
        Entities.Notice notice = new Entities.Notice();
        notice.setTitle(request.getTitle().trim());
        notice.setContent(request.getContent().trim());
        notice.setStatus(request.getStatus() == null ? 1 : request.getStatus());
        if (id == null) {
            LoginUser user = UserContext.get();
            notice.setPublisherId(user == null ? null : user.id());
            notice.setPublisherName(user == null ? "系统"
                    : (StringUtils.hasText(user.realName()) ? user.realName() : user.username()));
            notice.setCreatedAt(LocalDateTime.now());
            noticeMapper.insert(notice);
            return notice.getId();
        }
        Entities.Notice exists = noticeMapper.selectById(id);
        if (exists == null) {
            throw new BizException("公告不存在");
        }
        notice.setId(id);
        noticeMapper.updateById(notice);
        return id;
    }

    public void publish(Long id, Integer status) {
        Entities.Notice exists = noticeMapper.selectById(id);
        if (exists == null) {
            throw new BizException("公告不存在");
        }
        Entities.Notice update = new Entities.Notice();
        update.setId(id);
        update.setStatus(status == null ? 1 : status);
        noticeMapper.updateById(update);
    }

    public void delete(Long id) {
        noticeMapper.deleteById(id);
    }

    private ConfigDtos.NoticeRow toRow(Entities.Notice notice) {
        return new ConfigDtos.NoticeRow(notice.getId(), notice.getTitle(), notice.getContent(),
                notice.getPublisherName(), notice.getStatus(), notice.getCreatedAt());
    }
}
