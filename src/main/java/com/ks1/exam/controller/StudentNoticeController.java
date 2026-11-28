package com.ks1.exam.controller;

import com.ks1.exam.common.ApiResult;
import com.ks1.exam.dto.ConfigDtos;
import com.ks1.exam.service.NoticeService;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * 学员端：首页公告
 */
@Tag(name = "学员-公告")
@RestController
@RequestMapping("/api/v1/student")
@RequiredArgsConstructor
public class StudentNoticeController {

    private final NoticeService noticeService;

    @GetMapping("/notices")
    public ApiResult<List<ConfigDtos.NoticeRow>> notices(@RequestParam(defaultValue = "5") Integer limit) {
        return ApiResult.ok(noticeService.latest(limit));
    }
}
