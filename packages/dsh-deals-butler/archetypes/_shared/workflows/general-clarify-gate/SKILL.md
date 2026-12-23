---
name: wf-general-clarify-gate
description: 关键未知项澄清门禁：防止未知新业态填假 0 凑出高毛利。
disable-model-invocation: true
user-invocable: true
---

# 关键未知项澄清门禁

- **铁律**：存在关键未知成本或未知账期时，绝不补“看起来合理的默认值”或假 0。
- **步骤**：
  1. 列出已知收入与已核实硬成本。
  2. 通过 `ask_user_question` 一次问清最致命的 1–3 个未知项（大头成本、垫资天数、唯一结算依据）。
  3. 仅当已知硬成本本身已跌破底线时允许直判「不能接」；其余情况一律锁死「待核实」。
