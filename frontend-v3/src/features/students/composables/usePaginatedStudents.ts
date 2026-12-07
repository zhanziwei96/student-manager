import { ref, computed, watch, type Ref } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { studentsApi } from '@/api'
import { classesApi } from '@/api/classes'
import type { Student } from '@/types'
import type { ClassOption } from '../types'

/**
 * 学生列表分页 Composable（admin/teacher 学生管理页共用）
 *
 * - 浏览模式：服务端分页（limit/offset），total 由后端返回
 * - 搜索模式：拉取当前班级筛选下的全量数据，前端按关键词过滤
 *   （搜索需跨页匹配，故搜索时不分页）
 * - 班级选项来自 /classes 接口，不再依赖全量学生列表
 * - includeInactive：是否包含非在读学籍学生（仅 admin 管理页传 true；
 *   后端对非 admin 角色忽略该参数）
 */
export function usePaginatedStudents(
  pageSize = 50,
  cohortYear?: Ref<string | undefined>,
  options?: { includeInactive?: boolean },
) {
  const page = ref(1)
  const searchQuery = ref('')
  const classId = ref('')

  const isSearching = computed(() => searchQuery.value.trim().length > 0)

  // 班级选项（/classes 接口：班级管理列表，含学生数；传入届时按届过滤）
  const { data: classes } = useQuery({
    queryKey: ['classes', cohortYear],
    queryFn: () => classesApi.list(cohortYear?.value || undefined),
    staleTime: 1000 * 60 * 5,
  })

  // 届切换后班级选项变化，重置已选班级并自动选中新届第一个班级
  if (cohortYear) {
    watch(cohortYear, () => {
      classId.value = ''
    })
  }

  const classOptions = computed<ClassOption[]>(() => [
    { value: '', label: '全部班级', count: 0 },
    ...(classes.value ?? []).map((c) => ({ value: String(c.id), label: c.display_name, count: 0 })),
  ])

  // 查询参数：搜索时不分页（拉全量前端过滤），否则服务端分页
  const queryParams = computed(() => ({
    class_id: classId.value ? Number(classId.value) : undefined,
    limit: isSearching.value ? undefined : pageSize,
    offset: isSearching.value ? undefined : (page.value - 1) * pageSize,
    include_inactive: options?.includeInactive || undefined,
  }))

  const { data, isPending, error, refetch } = useQuery({
    queryKey: ['students', 'paginated', queryParams],
    queryFn: () => studentsApi.getPaginated(queryParams.value),
    staleTime: 1000 * 60 * 5,
  })

  const items = computed(() => data.value?.items ?? [])
  const total = computed(() => data.value?.total ?? items.value.length)
  const totalPages = computed(() => Math.max(1, Math.ceil(total.value / pageSize)))

  // 展示列表：搜索模式前端过滤，分页模式直接展示当前页
  const filteredStudents = computed<Student[]>(() => {
    if (!isSearching.value) return items.value
    const q = searchQuery.value.trim().toLowerCase()
    return items.value.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.student_id.toLowerCase().includes(q) ||
        s.class_name.toLowerCase().includes(q),
    )
  })

  // 切换班级/搜索时回到第一页
  watch([searchQuery, classId], () => {
    page.value = 1
  })

  // 默认选中第一个班级（与原行为一致）
  const selectFirstClass = () => {
    if (!classId.value && classes.value && classes.value.length > 0) {
      classId.value = String(classes.value[0].id)
    }
  }
  watch(classes, selectFirstClass, { immediate: true })

  const setSearchQuery = (query: string) => {
    searchQuery.value = query
  }

  const setClassFilter = (id: string) => {
    classId.value = id
  }

  return {
    page,
    pageSize,
    searchQuery,
    classId,
    isSearching,
    classOptions,
    filteredStudents,
    total,
    totalPages,
    isPending,
    error,
    refetch,
    setSearchQuery,
    setClassFilter,
    selectFirstClass,
  }
}
