package com.ks1.exam;

import org.mybatis.spring.annotation.MapperScan;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

/**
 * 考试1号 · 在线考试系统
 */
@EnableScheduling
@SpringBootApplication
@MapperScan("com.ks1.exam.domain.mapper")
public class ExamOneApplication {

    public static void main(String[] args) {
        SpringApplication.run(ExamOneApplication.class, args);
    }
}
