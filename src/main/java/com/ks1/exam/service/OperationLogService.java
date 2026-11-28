package com.ks1.exam.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.ks1.exam.common.LoginUser;
import com.ks1.exam.common.PageResult;
import com.ks1.exam.common.UserContext;
import com.ks1.exam.domain.entity.Entities;
import com.ks1.exam.domain.mapper.OperationLogMapper;
import com.ks1.exam.dto.ConfigDtos;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

import java.time.LocalDateTime;
import java.util.List;

/**
 * 后台操作日志：登录、答题交卷、题库导入、考试发布、规则调整等关键动作留痕。
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class OperationLogService {

    private final OperationLogMapper logMapper;

    /** 记录当前登录用户的操作，失败不影响业务 */
    public void record(String action, String detail) {
        LoginUser user = UserContext.get();
        record(user == null ? null : user.id(),
                user == null ? "系统" : (StringUtils.hasText(user.realName())
                        ? user.realName() : user.username()),
                action, detail);
    }

    /** 指定操作人（如登录场景，尚未建立登录上下文） */
    public void record(Long userId, String userName, String action, String detail) {
        try {
            Entities.OperationLog row = new Entities.OperationLog();
            row.setUserId(userId);
            row.setUserName(StringUtils.hasText(userName) ? userName : "系统");
            row.setAction(action);
            row.setDetail(detail != null && detail.length() > 500 ? detail.substring(0, 500) : detail);
            row.setCreatedAt(LocalDateTime.now());
            logMapper.insert(row);
        } catch (Exception e) {
            log.warn("操作日志写入失败：{}", e.getMessage());
        }
    }

    public PageResult<ConfigDtos.LogRow> page(String keyword, long pageNo, long pageSize) {
        LambdaQueryWrapper<Entities.OperationLog> wrapper = new LambdaQueryWrapper<>();
        if (StringUtils.hasText(keyword)) {
            String kw = keyword.trim();
            wrapper.and(w -> w.like(Entities.OperationLog::getUserName, kw)
                    .or().like(Entities.OperationLog::getAction, kw)
                    .or().like(Entities.OperationLog::getDetail, kw));
        }
        wrapper.orderByDesc(Entities.OperationLog::getId);
        Page<Entities.OperationLog> result = logMapper.selectPage(new Page<>(pageNo, pageSize), wrapper);
        List<ConfigDtos.LogRow> rows = result.getRecords().stream()
                .map(r -> new ConfigDtos.LogRow(r.getId(), r.getUserName(), r.getAction(), r.getDetail(),
                        r.getCreatedAt()))
                .toList();
        return new PageResult<>(result.getTotal(), rows);
    }
}
