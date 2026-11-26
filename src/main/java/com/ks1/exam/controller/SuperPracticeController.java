package com.ks1.exam.controller;

import com.ks1.exam.common.ApiResult;
import com.ks1.exam.dto.DailyPracticeDtos;
import com.ks1.exam.service.DailyPracticeService;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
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
 * 超级管理端：每日练习配置、生成、参与情况与节假日设置
 */
@Tag(name = "超级管理-每日练习")
@RestController
@RequestMapping("/api/v1/super/daily-practice")
@RequiredArgsConstructor
public class SuperPracticeController {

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

    @PostMapping("/generate")
    public ApiResult<DailyPracticeDtos.GenerateResult> generate(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
            @RequestParam(defaultValue = "false") boolean force) {
        return ApiResult.ok(dailyPracticeService.generate(date, force));
    }

    @GetMapping("/participation/{id}")
    public ApiResult<DailyPracticeDtos.ParticipationView> participation(@PathVariable Long id) {
        return ApiResult.ok(dailyPracticeService.participation(id));
    }

    @GetMapping("/holidays")
    public ApiResult<List<DailyPracticeDtos.HolidayRow>> holidays(@RequestParam(required = false) Integer year) {
        return ApiResult.ok(dailyPracticeService.listHolidays(year));
    }

    @PostMapping("/holidays")
    public ApiResult<Long> createHoliday(@Valid @RequestBody DailyPracticeDtos.SaveHolidayRequest request) {
        return ApiResult.ok(dailyPracticeService.saveHoliday(null, request));
    }

    @PutMapping("/holidays/{id}")
    public ApiResult<Long> updateHoliday(@PathVariable Long id,
                                         @Valid @RequestBody DailyPracticeDtos.SaveHolidayRequest request) {
        return ApiResult.ok(dailyPracticeService.saveHoliday(id, request));
    }

    @DeleteMapping("/holidays/{id}")
    public ApiResult<Void> deleteHoliday(@PathVariable Long id) {
        dailyPracticeService.deleteHoliday(id);
        return ApiResult.ok();
    }
}
