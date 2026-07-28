/**
 * 基础组件统一导出
 * 使用方式：import { BaseCard, BaseForm, BaseTable, SearchBar, ListPage, EditDialog } from '@/components/base'
 */
export { default as BaseCard } from './BaseCard.vue'
export { default as BaseForm } from './BaseForm.vue'
export { default as BaseTable } from './BaseTable.vue'
export { default as SearchBar } from './SearchBar.vue'
export { default as ListPage } from './ListPage.vue'
export { default as EditDialog } from './EditDialog.vue'
export { default as DictSelect } from './DictSelect.vue'
export { default as DictPickerDialog } from './DictPickerDialog.vue'
export { default as DictPickerInput } from './DictPickerInput.vue'
export { default as StockPickerDialog } from './StockPickerDialog.vue'
export { default as ConfirmDialog } from './ConfirmDialog.vue'
export { default as CalendarPanel } from '@/components/CalendarPanel.vue'

export type { FieldConfig, ColumnConfig, SelectOption, FieldType } from './types'
