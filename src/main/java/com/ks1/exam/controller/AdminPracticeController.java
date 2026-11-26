package com.ks1.exam.controller;

import com.ks1.exam.common.ApiResult;
import com.ks1.exam.dto.DailyPracticeDtos;
import com.ks1.exam.service.DailyPracticeService;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * 管理端（只读）：查看每日练习与员工参与情况
 */
@Tag(name = "管理-每日练习情况")
@RestController
@RequestMapping("/api/v1/admin/daily-practice")
@RequiredArgsConstructor
public class AdminPracticeController {

    private final DailyPracticeService dailyPracticeService;

    @GetMapping("/config")
    public ApiResult<DailyPracticeDtos.ConfigView> config() {
        return ApiResult.ok(dailyPracticeService.config());
    }

    @GetMapping("/list")
    public ApiResult<List<DailyPracticeDtos.AdminPracticeRow>> list(
            @RequestParam(defaultValue = "30") Integer days) {
        return ApiResult.ok(dailyPracticeService.adminList(days == null ? 30 : days));
    }

    @GetMapping("/participation/{id}")
    public ApiResult<DailyPracticeDtos.ParticipationView> participation(@PathVariable Long id) {
        return ApiResult.ok(dailyPracticeService.participation(id));
    }
}
