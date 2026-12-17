import { AppError } from '../utils/AppError';
import { CategoryModel } from '../models/Category';

export const categoryService = {
  list: () => CategoryModel.findAll(),

  async get(id: string) {
    const category = await CategoryModel.findById(id);
    if (!category) throw new AppError('Categoría no encontrada', 404);
    return category;
  },

  async create(name: string) {
    if (await CategoryModel.nameTaken(name)) throw new AppError('Ya existe una categoría con ese nombre', 409);
    return categoryService.get(await CategoryModel.create(name));
  },

  async update(id: string, name: string) {
    await categoryService.get(id);
    if (await CategoryModel.nameTaken(name, id)) throw new AppError('Ya existe una categoría con ese nombre', 409);
    await CategoryModel.update(id, name);
    return categoryService.get(id);
  },

  async remove(id: string) {
    await categoryService.get(id);
    if (await CategoryModel.hasProducts(id)) {
      throw new AppError('La categoría tiene productos asociados. Muévelos a otra categoría primero.', 409);
    }
    await CategoryModel.remove(id);
  },
};