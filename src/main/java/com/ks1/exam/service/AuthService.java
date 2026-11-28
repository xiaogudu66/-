package com.ks1.exam.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.ks1.exam.common.BizException;
import com.ks1.exam.common.JwtService;
import com.ks1.exam.common.LoginUser;
import com.ks1.exam.domain.entity.Entities;
import com.ks1.exam.domain.mapper.DeptMapper;
import com.ks1.exam.domain.mapper.UserMapper;
import com.ks1.exam.dto.AuthDtos;
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.util.Map;
import java.util.UUID;

/**
 * 登录、当前用户、修改密码、微信小程序免注册登录
 */
@Service
@RequiredArgsConstructor
public class AuthService {

    private final UserMapper userMapper;
    private final DeptMapper deptMapper;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final WxService wxService;
    private final OperationLogService operationLogService;

    public AuthDtos.LoginResult login(AuthDtos.LoginRequest request) {
        Entities.User user = userMapper.selectOne(new LambdaQueryWrapper<Entities.User>()
                .eq(Entities.User::getUsername, request.getUsername().trim())
                .last("limit 1"));
        if (user == null || !passwordEncoder.matches(request.getPassword(), user.getPasswordHash())) {
            throw new BizException("账号或密码错误");
        }
        if (user.getEnabled() != null && user.getEnabled() == 0) {
            throw new BizException("账号已停用，请联系管理员");
        }
        LoginUser loginUser = new LoginUser(user.getId(), user.getUsername(), user.getRealName(), user.getRoleCode());
        String token = jwtService.createToken(loginUser);
        operationLogService.record(user.getId(), user.getRealName(), "登录", "用户登录");
        return new AuthDtos.LoginResult(token, toInfo(user));
    }

    /**
     * 微信小程序登录：code 换 openid，手机号授权后自动建号，无需注册。
     * 手机号与配置的超级管理员手机号一致时自动成为 SUPER_ADMIN。
     */
    @Transactional
    public AuthDtos.LoginResult wxLogin(AuthDtos.WxLoginRequest request) {
        if (!StringUtils.hasText(request.getCode())) {
            throw new BizException("微信登录凭证缺失，请重试");
        }
        String openid = wxService.code2OpenId(request.getCode().trim());
        String phone = null;
        if (StringUtils.hasText(request.getPhoneCode())) {
            phone = wxService.getPhone(request.getPhoneCode().trim());
        } else if (wxService.isMock() && StringUtils.hasText(request.getMockPhone())) {
            phone = normalizePhone(request.getMockPhone());
        }
        if (!StringUtils.hasText(phone)) {
            throw new BizException("请先授权手机号再登录");
        }

        Entities.User user = userMapper.selectOne(new LambdaQueryWrapper<Entities.User>()
                .eq(Entities.User::getOpenid, openid)
                .last("limit 1"));
        if (user == null) {
            user = userMapper.selectOne(new LambdaQueryWrapper<Entities.User>()
                    .eq(Entities.User::getPhone, phone)
                    .or()
                    .eq(Entities.User::getUsername, phone)
                    .last("limit 1"));
        }

        if (user == null) {
            Entities.User created = new Entities.User();
            created.setUsername(phone);
            created.setPasswordHash(passwordEncoder.encode(UUID.randomUUID().toString()));
            created.setPhone(phone);
            created.setOpenid(openid);
            created.setRealName("微信用户" + phone.substring(7));
            created.setRoleCode(phone.equals(wxService.superAdminPhone()) ? "SUPER_ADMIN" : "EMPLOYEE");
            created.setEnabled(1);
            userMapper.insert(created);
            user = created;
        } else {
            Entities.User update = new Entities.User();
            update.setId(user.getId());
            boolean changed = false;
            if (!StringUtils.hasText(user.getOpenid())) {
                update.setOpenid(openid);
                user.setOpenid(openid);
                changed = true;
            }
            if (!StringUtils.hasText(user.getPhone())) {
                update.setPhone(phone);
                user.setPhone(phone);
                changed = true;
            }
            if (changed) {
                userMapper.updateById(update);
            }
        }

        // 开发者通过配置指定超管手机号：该手机号登录即拥有超级管理员权限
        String superPhone = wxService.superAdminPhone();
        if (StringUtils.hasText(superPhone) && superPhone.equals(phone)
                && !"SUPER_ADMIN".equals(user.getRoleCode())) {
            Entities.User promote = new Entities.User();
            promote.setId(user.getId());
            promote.setRoleCode("SUPER_ADMIN");
            promote.setEnabled(1);
            userMapper.updateById(promote);
            user.setRoleCode("SUPER_ADMIN");
            user.setEnabled(1);
        }

        if (user.getEnabled() != null && user.getEnabled() == 0) {
            throw new BizException("账号已停用，请联系管理员");
        }
        LoginUser loginUser = new LoginUser(user.getId(), user.getUsername(), user.getRealName(), user.getRoleCode());
        String token = jwtService.createToken(loginUser);
        operationLogService.record(user.getId(), user.getRealName(), "登录", "用户登录");
        return new AuthDtos.LoginResult(token, toInfo(user));
    }

    /** 小程序登录配置状态：是否开发模式、是否已配置 AppID */
    public Map<String, Object> wxStatus() {
        return Map.of(
                "mock", wxService.isMock(),
                "appIdConfigured", wxService.isAppIdConfigured());
    }

    /** 小程序个人资料修改 */
    @Transactional
    public AuthDtos.UserInfo updateProfile(Long userId, AuthDtos.ProfileRequest request) {
        Entities.User exists = userMapper.selectById(userId);
        if (exists == null) {
            throw new BizException(401, "用户不存在，请重新登录");
        }
        Entities.User update = new Entities.User();
        update.setId(userId);
        update.setRealName(request.getRealName());
        if (request.getDeptId() != null) {
            update.setDeptId(request.getDeptId());
        }
        userMapper.updateById(update);
        return toInfo(userMapper.selectById(userId));
    }

    public AuthDtos.UserInfo currentUser(Long userId) {
        Entities.User user = userMapper.selectById(userId);
        if (user == null) {
            throw new BizException(401, "用户不存在，请重新登录");
        }
        return toInfo(user);
    }

    public void changePassword(Long userId, AuthDtos.ChangePasswordRequest request) {
        Entities.User user = userMapper.selectById(userId);
        if (user == null) {
            throw new BizException(401, "用户不存在，请重新登录");
        }
        if (!passwordEncoder.matches(request.getOldPassword(), user.getPasswordHash())) {
            throw new BizException("原密码不正确");
        }
        if (request.getNewPassword() == null || request.getNewPassword().length() < 6) {
            throw new BizException("新密码至少 6 位");
        }
        Entities.User update = new Entities.User();
        update.setId(userId);
        update.setPasswordHash(passwordEncoder.encode(request.getNewPassword()));
        userMapper.updateById(update);
    }

    private AuthDtos.UserInfo toInfo(Entities.User user) {
        String deptName = null;
        if (user.getDeptId() != null) {
            Entities.Dept dept = deptMapper.selectById(user.getDeptId());
            deptName = dept == null ? null : dept.getDeptName();
        }
        return new AuthDtos.UserInfo(user.getId(), user.getUsername(), user.getPhone(), user.getRealName(),
                user.getRoleCode(), user.getDeptId(), deptName);
    }

    private String normalizePhone(String value) {
        if (!StringUtils.hasText(value)) {
            return null;
        }
        String phone = value.replaceAll("[^0-9]", "");
        if (phone.length() != 11) {
            throw new BizException("手机号格式不正确");
        }
        return phone;
    }
}
