import { useCallback, useState, useEffect } from 'react'
import { supabase } from '@/lib/supabase/client'
import { notify } from '@/lib/notify'

export interface ApiResponse<T> {
  success: boolean
  data?: T
  error?: string
  message?: string
}

export function useSkills(userId?: string) {
  const [skills, setSkills] = useState<string[]>([])
  const [loading, setLoading] = useState(Boolean(userId))
  const [error, setError] = useState<string | null>(null)

  // El estado se actualiza en los callbacks de la promesa, después de responder.
  const leer = useCallback(() => {
    if (!userId) return Promise.resolve()
    return Promise.resolve(
      supabase
        .from('skills')
        .select('skill_name')
        .eq('user_id', userId)
        .order('created_at', { ascending: true }),
    )
      .then(({ data, error }) => {
        if (error) throw error
        setSkills(data?.map(item => item.skill_name) || [])
        setError(null)
      })
      .catch((err: unknown) => {
        setError('Failed to fetch skills')
        console.error('Error fetching skills:', err instanceof Error ? err.message : JSON.stringify(err))
      })
      .finally(() => setLoading(false))
  }, [userId])

  const fetchSkills = useCallback(() => {
    if (!userId) return Promise.resolve()
    setLoading(true)
    setError(null)
    return leer()
  }, [userId, leer])

  // Con usuario, se muestra la carga desde el primer render y al cambiar de usuario.
  const [cargadoPara, setCargadoPara] = useState(userId)
  if (cargadoPara !== userId) {
    setCargadoPara(userId)
    setLoading(Boolean(userId))
    setError(null)
  }
  useEffect(() => { void leer() }, [leer])

  const addSkill = async (skill: string) => {
    if (!userId) return { success: false, error: 'No user ID available' }

    try {
      setError(null)

      const trimmedSkill = skill.trim()

      // Verificar si la skill ya existe
      if (skills.includes(trimmedSkill)) {
        return { success: false, error: 'Skill already exists' }
      }

      const { error } = await supabase
        .from('skills')
        .insert({
          user_id: userId,
          skill_name: trimmedSkill
        })
        .select()
        .single()

      if (error) throw error

      // Actualizar el estado local
      setSkills(prev => [...prev, trimmedSkill])

      notify.success('Habilidad agregada')
      return { success: true, message: 'Skill added successfully' }
    } catch (err) {
      const errorMessage = 'Failed to add skill'
      setError(errorMessage)
      console.error('Error adding skill:', err)
      notify.error('No se pudo agregar la habilidad')
      return { success: false, error: errorMessage }
    }
  }

  const removeSkill = async (skill: string) => {
    if (!userId) return { success: false, error: 'No user ID available' }

    try {
      setError(null)

      const { error } = await supabase
        .from('skills')
        .delete()
        .eq('user_id', userId)
        .eq('skill_name', skill)

      if (error) throw error

      // Actualizar el estado local
      setSkills(prev => prev.filter(s => s !== skill))

      notify.success('Habilidad eliminada')
      return { success: true, message: 'Skill removed successfully' }
    } catch (err) {
      const errorMessage = 'Failed to remove skill'
      setError(errorMessage)
      console.error('Error removing skill:', err)
      notify.error('No se pudo eliminar la habilidad')
      return { success: false, error: errorMessage }
    }
  }

  return {
    skills,
    loading,
    error,
    fetchSkills,
    addSkill,
    removeSkill,
  }
}