package com.ks1.exam.config;

import com.baomidou.mybatisplus.annotation.DbType;
import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.extension.plugins.MybatisPlusInterceptor;
import com.baomidou.mybatisplus.extension.plugins.inner.PaginationInnerInterceptor;
import com.fasterxml.jackson.datatype.jsr310.deser.LocalDateTimeDeserializer;
import com.fasterxml.jackson.datatype.jsr310.ser.LocalDateTimeSerializer;
import com.ks1.exam.domain.entity.Entities;
import com.ks1.exam.domain.mapper.ExamMapper;
import com.ks1.exam.domain.mapper.PaperMapper;
import com.ks1.exam.domain.mapper.PaperQuestionMapper;
import com.ks1.exam.domain.mapper.QuestionMapper;
import com.ks1.exam.domain.mapper.UserMapper;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.jackson.Jackson2ObjectMapperBuilderCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;

/**
 * 系统基础配置：密码加密、分页插件、时间格式、初始管理员。
 */
@Slf4j
@Configuration
public class AppConfig {

    private static final DateTimeFormatter TIME_FORMAT = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    public MybatisPlusInterceptor mybatisPlusInterceptor() {
        MybatisPlusInterceptor interceptor = new MybatisPlusInterceptor();
        PaginationInnerInterceptor pagination = new PaginationInnerInterceptor(DbType.MYSQL);
        pagination.setMaxLimit(500L);
        interceptor.addInnerInterceptor(pagination);
        return interceptor;
    }

    @Bean
    public Jackson2ObjectMapperBuilderCustomizer jacksonCustomizer() {
        return builder -> builder
                .serializerByType(LocalDateTime.class, new LocalDateTimeSerializer(TIME_FORMAT))
                .deserializerByType(LocalDateTime.class, new LocalDateTimeDeserializer(TIME_FORMAT));
    }

    /**
     * 首次启动时若没有超级管理员，按配置创建超级管理员账号。
     * 超级管理员只能由系统初始化生成，不能注册、也不能通过接口创建。
     */
    @Bean
    public ApplicationRunner bootstrapAdmin(UserMapper userMapper,
                                            PasswordEncoder passwordEncoder,
                                            @Value("${ks1.bootstrap-super-admin.username:superadmin}") String username,
                                            @Value("${ks1.bootstrap-super-admin.password:123456}") String password,
                                            @Value("${ks1.bootstrap-super-admin.real-name:超级管理员}") String realName,
                                            @Value("${ks1.bootstrap-super-admin.phone:}") String phone) {
        return args -> {
            try {
                Long superCount = userMapper.selectCount(
                        new LambdaQueryWrapper<Entities.User>().eq(Entities.User::getRoleCode, "SUPER_ADMIN"));
                Entities.User exists = userMapper.selectOne(new LambdaQueryWrapper<Entities.User>()
                        .eq(Entities.User::getUsername, username)
                        .last("limit 1"));
                if (exists != null) {
                    Entities.User promote = new Entities.User();
                    promote.setId(exists.getId());
                    promote.setRoleCode("SUPER_ADMIN");
                    promote.setEnabled(1);
                    userMapper.updateById(promote);
                    bindPhone(userMapper, exists.getId(), phone);
                    log.warn("已将账号 {} 升级为超级管理员，请登录后立即修改密码", username);
                    return;
                }
                if (superCount != null && superCount > 0) {
                    return;
                }
                Entities.User admin = new Entities.User();
                admin.setUsername(username);
                admin.setPasswordHash(passwordEncoder.encode(password));
                admin.setRealName(realName);
                admin.setRoleCode("SUPER_ADMIN");
                admin.setEnabled(1);
                String bindPhone = normalizePhone(phone);
                if (bindPhone != null) {
                    Long used = userMapper.selectCount(new LambdaQueryWrapper<Entities.User>()
                            .eq(Entities.User::getPhone, bindPhone));
                    admin.setPhone(used == null || used == 0 ? bindPhone : null);
                }
                userMapper.insert(admin);
                log.warn("已创建超级管理员账号：{} / {}，请登录后立即修改密码", username, password);
            } catch (Exception e) {
                log.error("初始化超级管理员失败，请确认数据库 ks1_exam 已执行 db/init.sql：{}", e.getMessage());
            }
        };
    }

    /** 将配置的超管手机号安全地绑定到指定账号（手机号已被占用时跳过） */
    private void bindPhone(UserMapper userMapper, Long userId, String phone) {
        String value = normalizePhone(phone);
        if (value == null) {
            return;
        }
        Long used = userMapper.selectCount(new LambdaQueryWrapper<Entities.User>()
                .eq(Entities.User::getPhone, value)
                .ne(Entities.User::getId, userId));
        if (used != null && used > 0) {
            log.warn("超管手机号 {} 已被其他账号占用，跳过绑定", value);
            return;
        }
        Entities.User update = new Entities.User();
        update.setId(userId);
        update.setPhone(value);
        userMapper.updateById(update);
    }

    private String normalizePhone(String phone) {
        if (phone == null) {
            return null;
        }
        String value = phone.replaceAll("[^0-9]", "");
        return value.length() == 11 ? value : null;
    }

    /**
     * 首次启动时准备一套演示数据（学员账号 + 演示试卷 + 已发布考试），便于直接试用。
     * 不需要时可在配置中设置 ks1.bootstrap-demo: false 关闭。
     */
    @Bean
    public ApplicationRunner bootstrapDemo(UserMapper userMapper,
                                           PasswordEncoder passwordEncoder,
                                           QuestionMapper questionMapper,
                                           PaperMapper paperMapper,
                                           PaperQuestionMapper paperQuestionMapper,
                                           ExamMapper examMapper,
                                           @Value("${ks1.bootstrap-demo:true}") boolean enabled) {
        return args -> {
            if (!enabled) {
                return;
            }
            try {
                Long employees = userMapper.selectCount(
                        new LambdaQueryWrapper<Entities.User>().eq(Entities.User::getRoleCode, "EMPLOYEE"));
                if (employees == null || employees == 0) {
                    Entities.User student = new Entities.User();
                    student.setUsername("student");
                    student.setPasswordHash(passwordEncoder.encode("123456"));
                    student.setRealName("演示学员");
                    student.setRoleCode("EMPLOYEE");
                    student.setEnabled(1);
                    userMapper.insert(student);
                    log.warn("已创建演示学员账号：student / 123456");
                }

                List<Entities.Question> questions = questionMapper.selectList(null);
                if (questions.isEmpty()) {
                    return;
                }

                Entities.Paper paper = paperMapper.selectOne(new LambdaQueryWrapper<Entities.Paper>()
                        .notLike(Entities.Paper::getTitle, "每日练习-%")
                        .orderByAsc(Entities.Paper::getId).last("limit 1"));
                if (paper == null) {
                    int scorePer = 10;
                    paper = new Entities.Paper();
                    paper.setTitle("安全知识测试卷");
                    paper.setDescription("系统预置的演示试卷，可在管理端修改");
                    paper.setQuestionCount(questions.size());
                    paper.setTotalScore(scorePer * questions.size());
                    paper.setStatus(1);
                    paperMapper.insert(paper);
                    int sort = 1;
                    for (Entities.Question q : questions) {
                        Entities.PaperQuestion pq = new Entities.PaperQuestion();
                        pq.setPaperId(paper.getId());
                        pq.setQuestionId(q.getId());
                        pq.setScore(scorePer);
                        pq.setSortNo(sort++);
                        paperQuestionMapper.insert(pq);
                    }
                    log.info("已创建演示试卷：{}", paper.getTitle());
                }

                Long exams = examMapper.selectCount(new LambdaQueryWrapper<Entities.Exam>()
                        .eq(Entities.Exam::getDailyFlag, 0));
                if (exams != null && exams > 0) {
                    return;
                }
                LocalDateTime now = LocalDateTime.now();
                Integer total = paper.getTotalScore() == null ? 100 : paper.getTotalScore();
                Entities.Exam exam = new Entities.Exam();
                exam.setPaperId(paper.getId());
                exam.setTitle("安全知识考试");
                exam.setStartAt(now.minusHours(1));
                exam.setEndAt(now.plusDays(30));
                exam.setDurationMinutes(60);
                exam.setPassScore((int) Math.ceil(total * 0.6));
                exam.setMaxAttempts(3);
                exam.setPublished(1);
                examMapper.insert(exam);
                log.info("已发布演示考试：{}，有效期 30 天", exam.getTitle());
            } catch (Exception e) {
                log.error("初始化演示数据失败：{}", e.getMessage());
            }
        };
    }
}
