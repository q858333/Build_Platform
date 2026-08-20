export function validateGitPullState({ dirty, branch, upstream }) {
  if (dirty) throw new Error("工作区有未提交改动，无法执行 git pull --rebase");
  if (!branch) throw new Error("当前分支不可用（detached HEAD），无法执行 Git Pull");
  if (!upstream) throw new Error(`当前分支 ${branch} 没有关联上游分支`);
}
