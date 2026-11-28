package com.ks1.exam.controller;

import com.ks1.exam.common.ApiResult;
import com.ks1.exam.common.PageResult;
import com.ks1.exam.dto.ConfigDtos;
import com.ks1.exam.service.ConfigService;
import com.ks1.exam.service.NoticeService;
import com.ks1.exam.service.OperationLogService;
import com.ks1.exam.service.WeeklyExamService;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.List;

/**
 * 超级管理端：规则配置、周考组卷、操作日志与通知公告
 */
@Tag(name = "超级管理-规则与公告")
@RestController
@RequestMapping("/api/v1/super")
@RequiredArgsConstructor
public class SuperConfigController {

    private final ConfigService configService;
    private final WeeklyExamService weeklyExamService;
    private final OperationLogService operationLogService;
    private final NoticeService noticeService;

    @GetMapping("/config")
    public ApiResult<List<ConfigDtos.ConfigItem>> config() {
        return ApiResult.ok(configService.all());
    }

    @PutMapping("/config")
    public ApiResult<Void> saveConfig(@RequestBody ConfigDtos.SaveConfigRequest request) {
        configService.save(request == null ? null : request.getValues());
        operationLogService.record("修改规则配置", "调整每日练习/周考规则");
        return ApiResult.ok();
    }

    @GetMapping("/weekly-config")
    public ApiResult<List<ConfigDtos.WeeklyConfigItem>> weeklyConfig() {
        return ApiResult.ok(weeklyExamService.listWeeklyConfigs());
    }

    @PutMapping("/weekly-config")
    public ApiResult<Void> saveWeeklyConfig(@RequestBody ConfigDtos.SaveWeeklyConfigRequest request) {
        weeklyExamService.saveWeeklyConfigs(request == null ? null : request.getItems());
        operationLogService.record("修改周考组卷", "调整各题库抽题数量");
        return ApiResult.ok();
    }

    /** 立即生成指定日期的周考（默认今天） */
    @PostMapping("/weekly-exam/generate")
    public ApiResult<ConfigDtos.WeeklyGenerateResult> generateWeeklyExam(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        ConfigDtos.WeeklyGenerateResult result = weeklyExamService.createWeeklyExam(date);
        operationLogService.record("生成周考", result.message());
        return ApiResult.ok(result);
    }

    @GetMapping("/logs")
    public ApiResult<PageResult<ConfigDtos.LogRow>> logs(@RequestParam(required = false) String keyword,
                                                         @RequestParam(defaultValue = "1") long page,
                                                         @RequestParam(defaultValue = "20") long size) {
        return ApiResult.ok(operationLogService.page(keyword, page, size));
    }

    @GetMapping("/notices")
    public ApiResult<PageResult<ConfigDtos.NoticeRow>> notices(@RequestParam(required = false) Integer status,
                                                               @RequestParam(defaultValue = "1") long page,
                                                               @RequestParam(defaultValue = "20") long size) {
        return ApiResult.ok(noticeService.page(status, page, size));
    }

    @PostMapping("/notices")
    public ApiResult<Long> createNotice(@RequestBody ConfigDtos.SaveNoticeRequest request) {
        Long id = noticeService.save(null, request);
        operationLogService.record("发布公告", request == null ? "" : request.getTitle());
        return ApiResult.ok(id);
    }

    @PutMapping("/notices/{id}")
    public ApiResult<Long> updateNotice(@PathVariable Long id,
                                        @RequestBody ConfigDtos.SaveNoticeRequest request) {
        Long saved = noticeService.save(id, request);
        operationLogService.record("编辑公告", request == null ? "" : request.getTitle());
        return ApiResult.ok(saved);
    }

    @PostMapping("/notices/{id}/publish")
    public ApiResult<Void> publishNotice(@PathVariable Long id,
                                         @RequestParam(defaultValue = "1") Integer status) {
        noticeService.publish(id, status);
        operationLogService.record("公告上下架", "公告ID=" + id + "，状态=" + status);
        return ApiResult.ok();
    }

    @DeleteMapping("/notices/{id}")
    public ApiResult<Void> deleteNotice(@PathVariable Long id) {
        noticeService.delete(id);
        operationLogService.record("删除公告", "公告ID=" + id);
        return ApiResult.ok();
    }
}
