#import <React/RCTViewManager.h>
#import <UIKit/UIKit.h>

@interface SommetSegments : UISegmentedControl
@property (nonatomic, copy) NSArray<NSString *> *segmentTitles;
@property (nonatomic) NSInteger activeIndex;
@property (nonatomic, copy) RCTDirectEventBlock onSegmentChange;
@end

@implementation SommetSegments

- (instancetype)initWithFrame:(CGRect)frame
{
  if ((self = [super initWithFrame:frame])) {
    [self addTarget:self action:@selector(segmentChanged) forControlEvents:UIControlEventValueChanged];
  }
  return self;
}

- (void)setSegmentTitles:(NSArray<NSString *> *)segmentTitles
{
  if ([_segmentTitles isEqualToArray:segmentTitles]) return;
  _segmentTitles = [segmentTitles copy];
  [self removeAllSegments];
  for (NSString *title in _segmentTitles) {
    [self insertSegmentWithTitle:title atIndex:self.numberOfSegments animated:NO];
  }
  [self setActiveIndex:_activeIndex];
}

- (void)setActiveIndex:(NSInteger)activeIndex
{
  _activeIndex = activeIndex;
  self.selectedSegmentIndex = activeIndex >= 0 && (NSUInteger)activeIndex < self.numberOfSegments
      ? activeIndex : UISegmentedControlNoSegment;
}

- (void)segmentChanged
{
  if (self.onSegmentChange && self.selectedSegmentIndex != UISegmentedControlNoSegment) {
    self.onSegmentChange(@{ @"index": @(self.selectedSegmentIndex) });
  }
}

@end

@interface SommetSegmentedControlManager : RCTViewManager
@end

@implementation SommetSegmentedControlManager

RCT_EXPORT_MODULE(SommetSegmentedControl)

- (UIView *)view
{
  return [[SommetSegments alloc] initWithFrame:CGRectZero];
}

RCT_EXPORT_VIEW_PROPERTY(segmentTitles, NSArray)
RCT_EXPORT_VIEW_PROPERTY(activeIndex, NSInteger)
RCT_EXPORT_VIEW_PROPERTY(onSegmentChange, RCTDirectEventBlock)

RCT_CUSTOM_VIEW_PROPERTY(darkAppearance, BOOL, SommetSegments)
{
  view.overrideUserInterfaceStyle = json
      ? ([RCTConvert BOOL:json] ? UIUserInterfaceStyleDark : UIUserInterfaceStyleLight)
      : UIUserInterfaceStyleUnspecified;
}

@end
