package com.ks1.exam.config;

import com.ks1.exam.service.DailyPracticeService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.core.annotation.Order;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * 每日练习定时任务：每天固定时间自动组卷，同时启动时补偿生成当天练习。
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class DailyPracticeScheduler {

    private final DailyPracticeService dailyPracticeService;

    /** 每天固定时间（默认 00:05）自动随机组卷并推送全体人员 */
    @Scheduled(cron = "${ks1.daily-practice.cron:0 5 0 * * ?}", zone = "Asia/Shanghai")
    public void generateEveryDay() {
        log.info("开始执行每日练习自动组卷任务");
        dailyPracticeService.generateToday();
    }

    /** 服务启动时检查当天练习是否已生成，避免零点前启动导致当天没有练习 */
    @Bean
    @Order(10)
    public ApplicationRunner dailyPracticeBootstrap() {
        return args -> dailyPracticeService.generateToday();
    }
}
