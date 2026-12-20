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
  MasterStockStateCounts,
  SoldOutPreviewResponse,
  ReleasePreviewResponse,
  ActualStockOnPreviewResponse,
  ActualStockOnRequest,
  ActualStockOffPreviewResponse,
  ActualStockOffRequest,
  ProductActualStockResponse,
} from '@/domain/entities/MasterProductEntity';
import type { OptionCheckSuffixRequest } from '@/domain/entities/OptionCheckSuffix';
import type { ElevenstNoticePreviewRequest, ElevenstNotification } from '@/domain/entities/ElevenstNotice';
import type { EsmNoticePreviewRequest, EsmNotification } from '@/domain/entities/EsmNotice';
import type { LotteonNoticePreviewRequest, LotteonNotification } from '@/domain/entities/LotteonNotice';

export class MasterProductUseCase {
  constructor(private repository: MasterProductRepository) {}

  list(params: MasterProductListParams): Promise<MasterProductPageResponse> {
    return this.repository.list(params);
  }

  getById(id: number): Promise<MasterProductResponse> {
    return this.repository.getById(id);
  }

  /** 같은 구성상품 조합의 마스터 (2609_46). 없으면 빈 배열 = 새로 만들어도 되는 조합. */
  findByComponents(productIds: number[]): Promise<MasterProductByComponents[]> {
    return this.repository.findByComponents(productIds);
  }

  /** 고른 물품이 하나라도 들어간 마스터 (2609_79 / UX D74·D79). 비어 있으면 빈 배열. */
  findByAnyComponent(productIds: number[]): Promise<MasterProductByAnyComponent[]> {
    return this.repository.findByAnyComponent(productIds);
  }

  create(data: MasterProductRequest): Promise<MasterProductResponse> {
    return this.repository.create(data);
  }

  update(id: number, data: MasterProductUpdateRequest): Promise<MasterProductResponse> {
    return this.repository.update(id, data);
  }

  /** 구성상품 + 옵션 전체를 한 번에 교체 (2609_64). 요청에 없는 기존 옵션은 삭제된다. */
  updateComposition(id: number, data: MasterCompositionRequest): Promise<MasterProductResponse> {
    return this.repository.updateComposition(id, data);
  }

  remove(id: number): Promise<void> {
    return this.repository.remove(id);
  }

  uploadImage(id: number, file: File): Promise<MasterProductResponse> {
    return this.repository.uploadImage(id, file);
  }

  addOption(id: number, data: MasterOptionRequest): Promise<MasterOptionResponse> {
    return this.repository.addOption(id, data);
  }

  updateOption(id: number, optionId: number, data: MasterOptionRequest): Promise<MasterOptionResponse> {
    return this.repository.updateOption(id, optionId, data);
  }

  deleteOption(id: number, optionId: number): Promise<void> {
    return this.repository.deleteOption(id, optionId);
  }

  getMatrix(id: number): Promise<ListingMatrixResponse> {
    return this.repository.getMatrix(id);
  }

  /** 모든 채널 셀의 옵션(옵션 ID 포함)을 한 번에 (2609_61). 셀이 없으면 `cells` 가 빈 배열이다. */
  getChannelOptions(id: number): Promise<MasterChannelOptionsResponse> {
    return this.repository.getChannelOptions(id);
  }

  getCategory(id: number): Promise<MasterCategoryResponse | null> {
    return this.repository.getCategory(id);
  }

  setCategory(id: number, data: MasterCategoryRequest): Promise<MasterCategoryResponse> {
    return this.repository.setCategory(id, data);
  }

  getPlatformCategories(id: number): Promise<MasterPlatformCategory[]> {
    return this.repository.getPlatformCategories(id);
  }

  setPlatformCategory(id: number, data: MasterPlatformCategoryRequest): Promise<MasterPlatformCategory> {
    return this.repository.setPlatformCategory(id, data);
  }

  deletePlatformCategory(id: number, platform: string): Promise<void> {
    return this.repository.deletePlatformCategory(id, platform);
  }

  getCategoryMeta(id: number, platform: string): Promise<CategoryMetaResponse> {
    return this.repository.getCategoryMeta(id, platform);
  }

  getCategorySchema(
    categoryId: number,
    platform: string,
    platformCategoryCode?: string | null,
  ): Promise<CategoryMetaSchemaResponse> {
    return this.repository.getCategorySchema(categoryId, platform, platformCategoryCode);
  }

  setCategoryAttributes(id: number, data: CategoryAttributesRequest): Promise<void> {
    return this.repository.setCategoryAttributes(id, data);
  }

  previewElevenstNotice(data: ElevenstNoticePreviewRequest): Promise<ElevenstNotification> {
    return this.repository.previewElevenstNotice(data);
  }

  previewEsmNotice(data: EsmNoticePreviewRequest): Promise<EsmNotification> {
    return this.repository.previewEsmNotice(data);
  }

  previewLotteonNotice(data: LotteonNoticePreviewRequest): Promise<LotteonNotification> {
    return this.repository.previewLotteonNotice(data);
  }

  updateTags(id: number, data: TagsUpdateRequest): Promise<MasterProductResponse> {
    return this.repository.updateTags(id, data);
  }

  updateRegistrationNameSuffix(id: number, data: OptionCheckSuffixRequest): Promise<void> {
    return this.repository.updateRegistrationNameSuffix(id, data);
  }

  updateShippingOverride(
    id: number,
    data: ShippingOverrideUpdateRequest,
  ): Promise<MasterProductResponse> {
    return this.repository.updateShippingOverride(id, data);
  }

  applyShippingOverrideToChannels(
    id: number,
    data?: ShippingForceApplyRequest,
  ): Promise<ShippingForceApplyResponse> {
    return this.repository.applyShippingOverrideToChannels(id, data);
  }

  soldOut(masterIds: number[]): Promise<MasterStockBatchResponse> {
    return this.repository.soldOut(masterIds);
  }

  soldOutPreview(masterIds: number[]): Promise<SoldOutPreviewResponse> {
    return this.repository.soldOutPreview(masterIds);
  }

  releaseSoldOut(masterIds: number[], reviveChannelPauses: boolean): Promise<MasterStockBatchResponse> {
    return this.repository.releaseSoldOut(masterIds, reviveChannelPauses);
  }

  releasePreview(masterIds: number[]): Promise<ReleasePreviewResponse> {
    return this.repository.releasePreview(masterIds);
  }

  stopSale(masterIds: number[]): Promise<MasterStockBatchResponse> {
    return this.repository.stopSale(masterIds);
  }

  resumeSale(masterIds: number[], reviveChannelPauses: boolean): Promise<MasterStockBatchResponse> {
    return this.repository.resumeSale(masterIds, reviveChannelPauses);
  }

  releaseChannelSoldOut(id: number, listingId: number): Promise<MasterStockResult> {
    return this.repository.releaseChannelSoldOut(id, listingId);
  }

  pauseChannel(id: number, listingId: number): Promise<MasterStockResult> {
    return this.repository.pauseChannel(id, listingId);
  }

  actualStockOnPreview(productIds: number[]): Promise<ActualStockOnPreviewResponse> {
    return this.repository.actualStockOnPreview(productIds);
  }

  turnOnActualStock(data: ActualStockOnRequest): Promise<MasterStockBatchResponse> {
    return this.repository.turnOnActualStock(data);
  }

  actualStockOffPreview(productIds: number[]): Promise<ActualStockOffPreviewResponse> {
    return this.repository.actualStockOffPreview(productIds);
  }

  turnOffActualStock(data: ActualStockOffRequest): Promise<MasterStockBatchResponse> {
    return this.repository.turnOffActualStock(data);
  }

  getProductActualStock(productId: number): Promise<ProductActualStockResponse> {
    return this.repository.getProductActualStock(productId);
  }

  changeActualStockMethod(productId: number, perSeller: boolean): Promise<MasterStockBatchResponse> {
    return this.repository.changeActualStockMethod(productId, perSeller);
  }

  clearSalePauses(listingOptionIds: number[]): Promise<MasterStockBatchResponse> {
    return this.repository.clearSalePauses(listingOptionIds);
  }

  getStockStateCounts(search?: string): Promise<MasterStockStateCounts> {
    return this.repository.getStockStateCounts(search);
  }
}
