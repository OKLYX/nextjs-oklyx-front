'use client';

import { axiosInstance } from '@/infrastructure/api/axiosInstance';
import type { MasterProductRepository } from '@/domain/repositories/MasterProductRepository';
import type {
  MasterProductResponse,
  MasterProductListParams,
  MasterProductPageResponse,
  MasterProductRequest,
  MasterProductByAnyComponent,
  MasterProductByComponents,
  MasterProductUpdateRequest,
  MasterCompositionRequest,
  MasterOptionRequest,
  MasterOptionResponse,
  MasterCategoryRequest,
  MasterCategoryResponse,
  MasterPlatformCategory,
  MasterPlatformCategoryRequest,
  CategoryMetaResponse,
  CategoryMetaSchemaResponse,
  CategoryAttributesRequest,
  ListingMatrixResponse,
  MasterChannelOptionsResponse,
  TagsUpdateRequest,
  ShippingOverrideUpdateRequest,
  ShippingForceApplyRequest,
  ShippingForceApplyResponse,
  MasterStockBatchResponse,
  MasterStockResult,
  MasterUnitStockResponse,
  MasterUnitStockRequest,
  MasterStockModeRequest,
  MasterChannelReleaseRequest,
  MasterStockStateCounts,
} from '@/domain/entities/MasterProductEntity';
import type { OptionCheckSuffixRequest } from '@/domain/entities/OptionCheckSuffix';
import type { ElevenstNoticePreviewRequest, ElevenstNotification } from '@/domain/entities/ElevenstNotice';
import type { EsmNoticePreviewRequest, EsmNotification } from '@/domain/entities/EsmNotice';
import type { LotteonNoticePreviewRequest, LotteonNotification } from '@/domain/entities/LotteonNotice';

const base = '/api/admin/master-products';
const lookupBase = '/api/admin/category-lookup';

export class MasterProductRepositoryImpl implements MasterProductRepository {
  // Paged list (110). `search` undefined => axios drops the key entirely.
  async list(params: MasterProductListParams): Promise<MasterProductPageResponse> {
    const response = await axiosInstance.get(base, {
      params: {
        page: params.page,
        size: params.size,
        sort: params.sort,
        search: params.search,
        stockState: params.stockState,
      },
    });
    return response.data.data;
  }

  async getById(id: number): Promise<MasterProductResponse> {
    const response = await axiosInstance.get(`${base}/${id}`);
    return response.data.data;
  }

  // 2609_46: 정확히 같은 구성상품 집합을 쓰는 마스터. 순서 무관(서버가 집합으로 비교),
  // 비어 있으면 서버를 부르지 않는다(백엔드는 productIds 를 필수 파라미터로 받는다).
  async findByComponents(productIds: number[]): Promise<MasterProductByComponents[]> {
    if (productIds.length === 0) return [];
    const response = await axiosInstance.get(`${base}/by-components`, {
      // 백엔드가 `List<Long>` 으로 받으므로 콤마 한 줄로 보낸다(axios 기본 배열 직렬화 회피).
      params: { productIds: productIds.join(',') },
    });
    return response.data.data;
  }

  // 2609_79 / UX D74·D79: 고른 물품이 하나라도 들어간 마스터. findByComponents 와 같은 규칙으로 부른다.
  async findByAnyComponent(productIds: number[]): Promise<MasterProductByAnyComponent[]> {
    if (productIds.length === 0) return [];
    const response = await axiosInstance.get(`${base}/by-any-component`, {
      params: { productIds: productIds.join(',') },
    });
    return response.data.data;
  }

  async create(data: MasterProductRequest): Promise<MasterProductResponse> {
    const response = await axiosInstance.post(base, data);
    return response.data.data;
  }

  async update(id: number, data: MasterProductUpdateRequest): Promise<MasterProductResponse> {
    const response = await axiosInstance.patch(`${base}/${id}`, data);
    return response.data.data;
  }

  // 2609_64: 구성상품 + 옵션 전체 원자 교체. 서버는 저장이 커밋된 뒤 셀 자산 재생성까지 끝내고
  // 응답하므로 채널이 많으면 몇 초 걸린다 — 호출부에서 버튼을 잠근다.
  async updateComposition(id: number, data: MasterCompositionRequest): Promise<MasterProductResponse> {
    const response = await axiosInstance.put(`${base}/${id}/composition`, data);
    return response.data.data;
  }

  async remove(id: number): Promise<void> {
    await axiosInstance.delete(`${base}/${id}`);
  }

  async uploadImage(id: number, file: File): Promise<MasterProductResponse> {
    const formData = new FormData();
    formData.append('file', file);
    const response = await axiosInstance.post(`${base}/${id}/image`, formData, {
      headers: { 'Content-Type': undefined },
    });
    return response.data.data;
  }

  async addOption(id: number, data: MasterOptionRequest): Promise<MasterOptionResponse> {
    const response = await axiosInstance.post(`${base}/${id}/options`, data);
    return response.data.data;
  }

  async updateOption(id: number, optionId: number, data: MasterOptionRequest): Promise<MasterOptionResponse> {
    const response = await axiosInstance.patch(`${base}/${id}/options/${optionId}`, data);
    return response.data.data;
  }

  async deleteOption(id: number, optionId: number): Promise<void> {
    await axiosInstance.delete(`${base}/${id}/options/${optionId}`);
  }

  async getMatrix(id: number): Promise<ListingMatrixResponse> {
    const response = await axiosInstance.get(`${base}/${id}/matrix`);
    return response.data.data;
  }

  // 2609_61/D6: 옵션×채널 표의 유일한 데이터 출처. 셀 수와 무관하게 호출 1번.
  async getChannelOptions(id: number): Promise<MasterChannelOptionsResponse> {
    const response = await axiosInstance.get(`${base}/${id}/channel-options`);
    return response.data.data;
  }

  async getCategory(id: number): Promise<MasterCategoryResponse | null> {
    const response = await axiosInstance.get(`${base}/${id}/category`);
    const data = response.data.data;
    // Backend returns { categoryId: null, categoryName: null } when unset.
    return data && data.categoryId != null ? data : null;
  }

  async setCategory(id: number, data: MasterCategoryRequest): Promise<MasterCategoryResponse> {
    const response = await axiosInstance.put(`${base}/${id}/category`, data);
    return response.data.data;
  }

  async getPlatformCategories(id: number): Promise<MasterPlatformCategory[]> {
    const response = await axiosInstance.get(`${base}/${id}/platform-categories`);
    return response.data.data;
  }

  async setPlatformCategory(
    id: number,
    data: MasterPlatformCategoryRequest,
  ): Promise<MasterPlatformCategory> {
    const response = await axiosInstance.put(`${base}/${id}/platform-categories`, data);
    return response.data.data;
  }

  async deletePlatformCategory(id: number, platform: string): Promise<void> {
    await axiosInstance.delete(`${base}/${id}/platform-categories/${platform}`);
  }

  async getCategoryMeta(id: number, platform: string): Promise<CategoryMetaResponse> {
    const response = await axiosInstance.get(`${base}/${id}/category-meta`, { params: { platform } });
    return response.data.data;
  }

  async getCategorySchema(
    categoryId: number,
    platform: string,
    platformCategoryCode?: string | null,
  ): Promise<CategoryMetaSchemaResponse> {
    // FEATURE_2610_12 / D45: a picked code wins on the server; the category id stays for the no-pick case.
    const response = await axiosInstance.get(`${lookupBase}/${platform}/meta`, {
      params: platformCategoryCode ? { categoryId, platformCategoryCode } : { categoryId },
    });
    return response.data.data;
  }

  async setCategoryAttributes(id: number, data: CategoryAttributesRequest): Promise<void> {
    await axiosInstance.patch(`${base}/${id}/category-attributes`, data);
  }

  async previewElevenstNotice(data: ElevenstNoticePreviewRequest): Promise<ElevenstNotification> {
    const response = await axiosInstance.post('/api/admin/elevenst/notice-preview', data);
    return response.data.data;
  }

  async previewEsmNotice(data: EsmNoticePreviewRequest): Promise<EsmNotification> {
    const response = await axiosInstance.post('/api/admin/esm/notice-preview', data);
    return response.data.data;
  }

  async previewLotteonNotice(data: LotteonNoticePreviewRequest): Promise<LotteonNotification> {
    const response = await axiosInstance.post('/api/admin/lotteon/notice-preview', data);
    return response.data.data;
  }

  async updateTags(id: number, data: TagsUpdateRequest): Promise<MasterProductResponse> {
    const response = await axiosInstance.patch(`${base}/${id}/tags`, data);
    return response.data.data;
  }

  // ResponseDTO<Void> — no unwrap.
  async updateRegistrationNameSuffix(id: number, data: OptionCheckSuffixRequest): Promise<void> {
    await axiosInstance.put(`${base}/${id}/registration-name-suffix`, data);
  }

  async updateShippingOverride(
    id: number,
    data: ShippingOverrideUpdateRequest,
  ): Promise<MasterProductResponse> {
    const response = await axiosInstance.patch(`${base}/${id}/shipping-override`, data);
    return response.data.data;
  }

  // Overwrite the selected channels with this master's shipping settings (77/79).
  // No body / empty listingIds = every linked channel except those using the market shipping values (FEATURE_2611_27 / D39).
  async applyShippingOverrideToChannels(
    id: number,
    data?: ShippingForceApplyRequest,
  ): Promise<ShippingForceApplyResponse> {
    const response = await axiosInstance.post(
      `${base}/${id}/shipping-override/apply-to-channels`,
      data ?? {},
    );
    return response.data.data;
  }

  // FEATURE_2612_03: bulk sold-out of the selected masters (E1).
  async soldOut(masterIds: number[]): Promise<MasterStockBatchResponse> {
    const response = await axiosInstance.post(`${base}/sold-out`, { masterIds });
    return response.data.data;
  }

  // FEATURE_2612_03: bulk release of the selected masters (E2).
  async releaseSoldOut(masterIds: number[]): Promise<MasterStockBatchResponse> {
    const response = await axiosInstance.post(`${base}/sold-out/release`, { masterIds });
    return response.data.data;
  }

  async getUnitStocks(id: number): Promise<MasterUnitStockResponse> {
    const response = await axiosInstance.get(`${base}/${id}/unit-stocks`);
    return response.data.data;
  }

  async saveUnitStocks(id: number, data: MasterUnitStockRequest): Promise<MasterStockResult> {
    const response = await axiosInstance.put(`${base}/${id}/unit-stocks`, data);
    return response.data.data;
  }

  async changeStockMode(id: number, data: MasterStockModeRequest): Promise<MasterStockResult> {
    const response = await axiosInstance.put(`${base}/${id}/stock-mode`, data);
    return response.data.data;
  }

  async releaseChannelSoldOut(id: number, listingId: number, data: MasterChannelReleaseRequest): Promise<MasterStockResult> {
    const response = await axiosInstance.post(`${base}/${id}/channels/${listingId}/sold-out/release`, data);
    return response.data.data;
  }

  async getStockStateCounts(search?: string): Promise<MasterStockStateCounts> {
    const response = await axiosInstance.get(`${base}/stock-state-counts`, { params: { search } });
    return response.data.data;
  }
}
