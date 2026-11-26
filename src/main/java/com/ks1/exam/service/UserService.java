package com.ks1.exam.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.ks1.exam.common.BizException;
import com.ks1.exam.common.PageResult;
import com.ks1.exam.domain.entity.Entities;
import com.ks1.exam.domain.mapper.DeptMapper;
import com.ks1.exam.domain.mapper.UserMapper;
import com.ks1.exam.dto.UserDtos;
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * 用户与部门管理
 */
@Service
@RequiredArgsConstructor
public class UserService {

    private final UserMapper userMapper;
    private final DeptMapper deptMapper;
    private final PasswordEncoder passwordEncoder;

    public PageResult<UserDtos.UserRow> page(String keyword, Long deptId, long pageNo, long pageSize) {
        LambdaQueryWrapper<Entities.User> wrapper = new LambdaQueryWrapper<>();
        if (StringUtils.hasText(keyword)) {
            String kw = keyword.trim();
            wrapper.and(w -> w.like(Entities.User::getUsername, kw)
                    .or().like(Entities.User::getRealName, kw)
                    .or().like(Entities.User::getPhone, kw));
        }
        if (deptId != null) {
            wrapper.eq(Entities.User::getDeptId, deptId);
        }
        wrapper.orderByDesc(Entities.User::getId);
        Page<Entities.User> result = userMapper.selectPage(new Page<>(pageNo, pageSize), wrapper);

        Map<Long, String> deptNames = deptNameMap();
        List<UserDtos.UserRow> rows = result.getRecords().stream()
                .map(u -> new UserDtos.UserRow(u.getId(), u.getUsername(), u.getPhone(), u.getRealName(), u.getDeptId(),
                        u.getDeptId() == null ? null : deptNames.get(u.getDeptId()),
                        u.getRoleCode(), u.getEnabled(), u.getCreatedAt()))
                .toList();
        return new PageResult<>(result.getTotal(), rows);
    }

    public Long create(UserDtos.SaveUserRequest request) {
        if (!StringUtils.hasText(request.getPassword()) || request.getPassword().length() < 6) {
            throw new BizException("初始密码至少 6 位");
        }
        Long exists = userMapper.selectCount(new LambdaQueryWrapper<Entities.User>()
                .eq(Entities.User::getUsername, request.getUsername().trim()));
        if (exists != null && exists > 0) {
            throw new BizException("登录账号已存在");
        }
        String phone = normalizePhone(request.getPhone());
        if (phone != null) {
            Long phoneExists = userMapper.selectCount(new LambdaQueryWrapper<Entities.User>()
                    .eq(Entities.User::getPhone, phone));
            if (phoneExists != null && phoneExists > 0) {
                throw new BizException("手机号已被其他账号使用");
            }
        }
        Entities.User user = new Entities.User();
        user.setUsername(request.getUsername().trim());
        user.setPhone(phone);
        user.setPasswordHash(passwordEncoder.encode(request.getPassword()));
        user.setRealName(request.getRealName());
        user.setDeptId(request.getDeptId());
        // 超级管理员只能由系统初始化生成，接口不允许创建
        user.setRoleCode(assignableRole(request.getRoleCode(), "EMPLOYEE"));
        user.setEnabled(request.getEnabled() == null ? 1 : request.getEnabled());
        userMapper.insert(user);
        return user.getId();
    }

    public void update(Long id, UserDtos.SaveUserRequest request) {
        Entities.User exists = userMapper.selectById(id);
        if (exists == null) {
            throw new BizException("用户不存在");
        }
        if ("SUPER_ADMIN".equals(exists.getRoleCode())) {
            throw new BizException("超级管理员账号不能被修改");
        }
        String phone = normalizePhone(request.getPhone());
        if (phone != null) {
            Long phoneExists = userMapper.selectCount(new LambdaQueryWrapper<Entities.User>()
                    .eq(Entities.User::getPhone, phone)
                    .ne(Entities.User::getId, id));
            if (phoneExists != null && phoneExists > 0) {
                throw new BizException("手机号已被其他账号使用");
            }
        }
        Entities.User user = new Entities.User();
        user.setId(id);
        user.setPhone(phone);
        user.setRealName(request.getRealName());
        user.setDeptId(request.getDeptId());
        user.setRoleCode(assignableRole(request.getRoleCode(), exists.getRoleCode()));
        user.setEnabled(request.getEnabled());
        if (StringUtils.hasText(request.getPassword())) {
            if (request.getPassword().length() < 6) {
                throw new BizException("密码至少 6 位");
            }
            user.setPasswordHash(passwordEncoder.encode(request.getPassword()));
        }
        userMapper.updateById(user);
    }

    /** 超级管理员指定管理员 / 取消管理员 */
    public void changeRole(Long id, String roleCode) {
        Entities.User exists = userMapper.selectById(id);
        if (exists == null) {
            throw new BizException("用户不存在");
        }
        if ("SUPER_ADMIN".equals(exists.getRoleCode())) {
            throw new BizException("超级管理员角色不可变更");
        }
        Entities.User user = new Entities.User();
        user.setId(id);
        user.setRoleCode(assignableRole(roleCode, "EMPLOYEE"));
        userMapper.updateById(user);
    }

    public void delete(Long id, Long currentUserId) {
        if (id.equals(currentUserId)) {
            throw new BizException("不能删除当前登录账号");
        }
        Entities.User exists = userMapper.selectById(id);
        if (exists == null) {
            throw new BizException("用户不存在");
        }
        if ("SUPER_ADMIN".equals(exists.getRoleCode())) {
            throw new BizException("超级管理员账号不能被删除");
        }
        userMapper.deleteById(id);
    }

    public List<UserDtos.DeptRow> listDepts() {
        return deptMapper.selectList(new LambdaQueryWrapper<Entities.Dept>()
                        .orderByAsc(Entities.Dept::getSortNo).orderByAsc(Entities.Dept::getId))
                .stream()
                .map(d -> new UserDtos.DeptRow(d.getId(), d.getDeptName(), d.getParentId(), d.getSortNo()))
                .toList();
    }

    public Long saveDept(Long id, UserDtos.SaveDeptRequest request) {
        Entities.Dept dept = new Entities.Dept();
        dept.setDeptName(request.getDeptName());
        dept.setParentId(request.getParentId() == null ? 0L : request.getParentId());
        dept.setSortNo(request.getSortNo() == null ? 0 : request.getSortNo());
        if (id == null) {
            deptMapper.insert(dept);
            return dept.getId();
        }
        dept.setId(id);
        deptMapper.updateById(dept);
        return id;
    }

    public void deleteDept(Long id) {
        Long used = userMapper.selectCount(new LambdaQueryWrapper<Entities.User>()
                .eq(Entities.User::getDeptId, id));
        if (used != null && used > 0) {
            throw new BizException("该部门下还有用户，不能删除");
        }
        deptMapper.deleteById(id);
    }

    private Map<Long, String> deptNameMap() {
        Map<Long, String> map = new HashMap<>();
        deptMapper.selectList(null).forEach(d -> map.put(d.getId(), d.getDeptName()));
        return map;
    }

    /** 手机号规范：去除非数字字符，必须为 11 位 */
    private String normalizePhone(String phone) {
        if (!StringUtils.hasText(phone)) {
            return null;
        }
        String value = phone.trim().replaceAll("[^0-9]", "");
        if (value.length() != 11) {
            throw new BizException("手机号格式不正确");
        }
        return value;
    }

    /** 接口只能分配普通员工或管理员，超级管理员不可注册、不可被指定 */
    private String assignableRole(String roleCode, String fallback) {
        if (!StringUtils.hasText(roleCode)) {
            return StringUtils.hasText(fallback) ? fallback : "EMPLOYEE";
        }
        if ("EMPLOYEE".equals(roleCode) || "ADMIN".equals(roleCode)) {
            return roleCode;
        }
        throw new BizException("只能设置为普通员工或管理员");
    }
}
