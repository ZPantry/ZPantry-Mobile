import { apiRequest, ApiError, type ApiMessageResponse } from "@/api/client";
import { endpoints } from "@/api/endpoints";
import { recipesApi, type Recipe, type UploadFile } from "@/api/recipes";
import type { TodayMenuItem } from "@/api/todayMenu";
import { randomUUID } from "expo-crypto";
import { appendUploadFile } from "@/api/uploadFile";
import { canonicalUnit } from "@/utils/units";

export type ImportSource = "RECEIPT" | "FOOD_IMAGE" | "AUTO";
export type ImportMethod = ImportSource | "TEXT" | "MENU";
export type ImportPreviewItem = {
  rawName: string; normalizedName: string; ingredientId: string | null;
  canonicalIngredientName: string | null; quantity: number | null; unit: string | null;
  price: number | null; confidence: number | null;
  resolverStatus: "RESOLVED" | "AMBIGUOUS" | "UNRESOLVED";
  reviewRequired?: boolean;
  sourceUnit?: string | null;
  flags?: Array<"LOW_CONFIDENCE" | "NO_QUANTITY" | "ANOMALY">;
  candidates?: Array<{ ingredientId: string; name: string; unit: string; matchScore: number }>;
};
export type ImportPreview = { sourceType: ImportMethod; items: ImportPreviewItem[]; warnings: string[]; analysisId?: string; imageTypeConfidence?: number | null; imageQuality?: "GOOD" | "LOW" | "UNREADABLE"; needsUserChoice?: boolean; reason?: string | null };
export type ImportItem = { ingredientId: string; quantity: number; unit: string };

export function buildMenuPreview(meals: Array<{ recipe: Recipe; servingSize: number }>): ImportPreview {
  if (!meals.length) throw new ApiError("Chọn ít nhất một món trong thực đơn.", 400);
  const items = new Map<string, ImportPreviewItem>();
  for (const { recipe, servingSize } of meals) {
    if (!Number.isFinite(servingSize) || servingSize <= 0 || !Number.isFinite(recipe.servingSize) || recipe.servingSize <= 0)
      throw new ApiError("Món " + recipe.name + " chưa có khẩu phần hợp lệ.", 400);
    if (!recipe.ingredients?.length) throw new ApiError("Món " + recipe.name + " chưa có nguyên liệu. Chọn món khác hoặc thêm thủ công.", 400);
    for (const ingredient of recipe.ingredients) {
      const quantity = ingredient.quantity * servingSize / recipe.servingSize;
      const unit = canonicalUnit(ingredient.unit);
      if (!ingredient.ingredientId || !Number.isFinite(quantity) || quantity <= 0 || !unit)
        throw new ApiError("Món " + recipe.name + " có nguyên liệu thiếu định lượng. Vui lòng kiểm tra công thức.", 400);
      const existing = items.get(ingredient.ingredientId);
      if (existing && canonicalUnit(existing.unit) !== unit)
        throw new ApiError("Nguyên liệu " + ingredient.ingredientName + " dùng đơn vị khác nhau giữa các món. Hãy chọn từng món để kiểm tra và quy đổi trước khi lưu.", 400);
      if (existing) existing.quantity = (existing.quantity || 0) + quantity;
      else items.set(ingredient.ingredientId, {
        rawName: ingredient.ingredientName || "Nguyên liệu", normalizedName: ingredient.ingredientName || "",
        ingredientId: ingredient.ingredientId, canonicalIngredientName: ingredient.ingredientName,
        quantity, unit, price: null, confidence: null, resolverStatus: "RESOLVED"
      });
    }
  }
  return { sourceType: "MENU", items: [...items.values()].map(item => ({ ...item, quantity: Number(item.quantity!.toFixed(4)) })), warnings: [] };
}

export function validateImportItems(items: ImportItem[]) {
  if (!items.length) throw new ApiError("Chọn ít nhất một nguyên liệu để thêm vào tủ.", 400);
  const lines = new Set<string>();
  for (const item of items) {
    if (!item.ingredientId || !Number.isFinite(item.quantity) || item.quantity < 0.0001 || !item.unit.trim() || item.unit.length > 50)
      throw new ApiError("Mỗi dòng cần nguyên liệu, số lượng lớn hơn 0 và đơn vị hợp lệ.", 400);
    const lineKey = `${item.ingredientId}:${canonicalUnit(item.unit)}`;
    if (lines.has(lineKey)) throw new ApiError("Có nguyên liệu bị trùng cùng đơn vị. Hãy gộp số lượng vào một dòng trước khi lưu.", 400);
    lines.add(lineKey);
  }
}

export const pantryImportApi = {
  async parseText(text: string): Promise<ImportPreview> {
    if (!text.trim() || text.trim().length > 2000) throw new ApiError("Nhập tên và số lượng thực phẩm từ 1 đến 2000 ký tự.", 400);
    const result = await apiRequest<ImportPreviewItem[]>(
      endpoints.pantryImport.text, { method: "POST", auth: true, body: JSON.stringify({ text: text.trim() }), timeoutMs: 90000 }
    );
    if (!Array.isArray(result)) throw new ApiError("Kết quả phân tích văn bản không hợp lệ.", 502);
    return { sourceType: "TEXT", warnings: [], items: result };
  },
  async fromMenu(meals: TodayMenuItem[]): Promise<ImportPreview> {
    if (!meals.length) throw new ApiError("Chọn ít nhất một món trong thực đơn.", 400);
    if (meals.some(meal => !(meal.recipeId || meal.mealId))) throw new ApiError("Có món chưa liên kết với công thức. Hãy chọn món khác.", 400);
    const recipes = new Map(await Promise.all([...new Set(meals.map(meal => (meal.recipeId || meal.mealId)!))].map(async id => [id, await recipesApi.get(id)] as const)));
    return buildMenuPreview(meals.map(meal => ({ recipe: recipes.get((meal.recipeId || meal.mealId)!)!, servingSize: meal.servingSize })));
  },
  async analyze(source: ImportSource, file: UploadFile): Promise<ImportPreview> {
    const body = new FormData();
    appendUploadFile(body, "image", file);
    body.append("expectedType", source);
    const result = await apiRequest<ImportPreview & { imageType?: string; ingredients?: ImportPreviewItem[] }>(endpoints.pantryImport.autoImage, {
      method: "POST", auth: true, body, timeoutMs: 90000
    });
    const items = result.ingredients;
    if (!Array.isArray(items)) throw new ApiError("Kết quả phân tích ảnh không hợp lệ. Vui lòng thử lại.", 502);
    if (result.imageType === "UNKNOWN")
      return { sourceType: "AUTO", items: [], warnings: [...(result.warnings || []), "Chưa xác định được loại ảnh. Hãy chọn ảnh thực phẩm hoặc hóa đơn rõ hơn."], analysisId: result.analysisId, imageTypeConfidence: result.imageTypeConfidence, imageQuality: result.imageQuality, needsUserChoice: result.needsUserChoice, reason: result.reason };
    return { sourceType: result.imageType === "RECEIPT" ? "RECEIPT" : "FOOD_IMAGE", items, warnings: result.warnings || [], analysisId: result.analysisId, imageTypeConfidence: result.imageTypeConfidence, imageQuality: result.imageQuality, needsUserChoice: result.needsUserChoice, reason: result.reason };
  },
  confirm(items: ImportItem[], analysisId?: string, idempotencyKey: string = randomUUID()) {
    validateImportItems(items);
    return apiRequest<ApiMessageResponse>(endpoints.pantryImport.confirm, {
      method: "POST", auth: true, headers: { "Idempotency-Key": idempotencyKey }, body: JSON.stringify({ analysisId, items })
    });
  }
};
