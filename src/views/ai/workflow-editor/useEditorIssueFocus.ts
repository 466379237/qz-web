/**
 * 校验问题定位：把 issue 上的 nodeKey / edgeKey 转成画布选中 + 聚焦
 * 抽出到 composable 是为了让 WorkflowEditor 保持在 300 行以内。
 */
import type { Ref } from 'vue'
import type { ValidationIssue } from './useGraphValidation'

export function useEditorIssueFocus(options: {
  selectedKey: Ref<string>
  focusNode: (nodeKey: string) => void
}) {
  /** 校验问题点击定位：节点直接聚焦；边问题定位到起点节点 */
  function focusIssue(issue: ValidationIssue) {
    if (issue.nodeKey) {
      options.selectedKey.value = issue.nodeKey
      options.focusNode(issue.nodeKey)
      return
    }
    if (issue.edgeKey) {
      const [source] = issue.edgeKey.split('->')
      if (source) {
        options.selectedKey.value = source
        options.focusNode(source)
      }
    }
  }

  return { focusIssue }
}
