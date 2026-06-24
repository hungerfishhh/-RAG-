import type { Role, User } from "../lib/types";

interface RoleSwitcherProps { currentUser: User | null; onLogin: (username: string) => void; }
const demoUsers: Array<{ username: string; role: Role; label: string; description: string }> = [
  { username: "admin", role: "admin", label: "管理员", description: "管理楼盘、房源、知识库和权限" },
  { username: "sales_chen", role: "sales", label: "销售", description: "跟进线索，用 AI 辅助回答客户" },
  { username: "customer_li", role: "customer", label: "客户", description: "浏览房源，咨询 AI 销售" },
];

export function RoleSwitcher({ currentUser, onLogin }: RoleSwitcherProps) {
  return (
    <div className="role-switcher" aria-label="身份切换">
      {demoUsers.map((user) => (
        <button className={currentUser?.username === user.username ? "role-card active" : "role-card"} key={user.username} onClick={() => onLogin(user.username)} type="button">
          <span>{user.label}</span>
          <strong>{user.description}</strong>
          <small>{user.role}</small>
        </button>
      ))}
    </div>
  );
}

