/**
 * 基础组件统一类型定义
 */

/** 字段类型枚举 */
export type FieldType = 'input' | 'select' | 'date' | 'dateRange' | 'number' | 'textarea' | 'switch' | 'display' | 'dictPicker' | 'tagsSelect'

/** 下拉选项 */
export interface SelectOption {
  label: string
  value: any
  /** 数据字典项说明（如股票方案备注），可空 */
  description?: string
}

/** 表单字段配置（BaseForm / SearchBar / EditDialog 共用） */
export interface FieldConfig {
  /** 字段名（对应 model 的 key） */
  prop: string
  /** 标签文本 */
  label: string
  /** 字段类型 */
  type: FieldType
  /** 控件宽度，如 '120px' */
  width?: string
  /** 占位提示 */
  placeholder?: string
  /** 是否必填（聊天动态表单等数据驱动场景用，用于构建校验规则） */
  required?: boolean
  /** select 类型的选项列表 */
  options?: SelectOption[]
  /** 是否可清空 */
  clearable?: boolean
  /** number 类型的最小值 */
  min?: number
  /** number 类型的最大值 */
  max?: number
  /** number 类型的小数位 */
  precision?: number
  /** number 类型的步进 */
  step?: number
  /** textarea 行数 */
  rows?: number
  /** date/dateRange 的值格式，默认 'YYYY-MM-DD' */
  valueFormat?: string
  /** 是否禁用 */
  disabled?: boolean
  /** 表单项的 prop（用于校验，默认同 prop） */
  propKey?: string
  /** 数据字典 key：当 type='select' 时，自动从此 key 加载选项列表 */
  dictKey?: string
  /** 选项分组映射（dictValue → 分组标题）：配置后下拉按 el-option-group 分组渲染，未匹配值归入「其他」组兜底 */
  optionGroups?: Record<string, string>
  /** 是否多选（dictPicker 使用，单选时 modelValue 为 string，多选时为 string[]；tagsSelect 恒为 string[]） */
  multiple?: boolean
  /** 跨列数（默认 1） */
  span?: number
  /** 字段是否显示（默认 true，false 时不渲染，天然不参与校验） */
  visible?: boolean
  /** 失焦回调（目前 number/input 类型支持，如联动填充逻辑） */
  onBlur?: (e?: FocusEvent) => void
  /** label 悬停提示（大白话说明该字段的作用与限制，不填则无提示） */
  tooltip?: string
  /** 是否在字段名后显示问号图标；仅配置 tooltip 时生效，默认 false */
  tooltipIcon?: boolean
  /** 提示气泡最大宽度，如 '360px'；长文案时用于换行，不传则沿用组件默认宽度 */
  tooltipMaxWidth?: string
}

/** 表格列配置 */
export interface ColumnConfig {
  /** 字段名 */
  prop: string
  /** 列标题 */
  label: string
  /**
   * 列宽
   * - 默认模式（fixedMode=false）下作为最小宽度，列可自适应拉伸
   * - 固定模式（fixedMode=true）下为绝对值
   */
  width?: number | string
  /** 最小列宽（固定模式下生效） */
  minWidth?: number | string
  /** 对齐方式 */
  align?: 'left' | 'center' | 'right'
  /** 文本格式化函数 */
  formatter?: (row: any) => string
  /** badge 渲染：返回文本和样式类名 */
  badge?: (row: any) => { text: string; class: string }
  /** 固定列 */
  fixed?: boolean | 'left' | 'right'
  /** 是否超长省略 */
  ellipsis?: boolean
  /** 是否可排序，'custom' 表示服务端排序 */
  sortable?: boolean | 'custom'
  /** 数据字典 key：启用字典标签渲染，根据 row[prop] 的值查找对应的 dictLabel 显示 */
  dictKey?: string
  /** 是否默认可见（仅用于自定义显示字段功能，默认 true） */
  visible?: boolean
}
